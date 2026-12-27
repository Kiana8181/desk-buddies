// Everything between the catalog on a server and a character on the disk, with a server that misbehaves on request.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createBlobs } from './blobs.js';
import { checkedAddress, createCatalog } from './catalog.js';
import { createInstaller, explain } from './installer.js';
import { createLibrary } from './library.js';
import { catalogOf, filesOf, packOf, print, quiet, tempDir, tick } from '../../../tests/help/pack.js';

async function server(t, files = {}) {
  const seen = [], special = {};
  const http1 = http.createServer((request, response) => {
    seen.push(request.url);
    if (special[request.url]) return special[request.url](request, response);
    const body = files[request.url];
    if (body === undefined) return response.writeHead(404).end();
    const etag = `"${print(body).sha256.slice(0, 8)}"`;
    if (request.headers['if-none-match'] === etag) return response.writeHead(304).end();
    response.writeHead(200, { etag }).end(body);
  });
  await new Promise((done) => { http1.listen(0, '127.0.0.1', done); });
  const close = () => new Promise((done) => { http1.close(done); http1.closeAllConnections(); });
  t.after(close);
  return { at: `http://127.0.0.1:${http1.address().port}`, files, seen, special, close };
}
const offer = (files, ...packs) => {
  files['/catalog/v1/catalog.json'] = JSON.stringify(catalogOf(...packs));
  for (const { pack, json, texts } of packs) for (const [name, text] of Object.entries({ ...texts, 'pack.json': json })) files[`/packs/${pack.id}/${pack.version}/${name}`] = text;
};

// ---- blobs ----
test('a file is downloaded once, checked, and then comes from the disk', async (t) => {
  const { at, seen, close } = await server(t, { '/a': 'hello' }), dir = path.join(await tempDir(t), 'cache'), blobs = createBlobs({ dir, fetch });
  const wish = { url: `${at}/a`, ...print('hello') }, bytes = [];
  const [one, two] = await Promise.all([blobs.get(wish, { onBytes: (n) => bytes.push(n) }), blobs.get(wish)]);
  assert.equal(one, two);
  assert.equal(await fs.readFile(one, 'utf8'), 'hello');
  await close();
  assert.equal(await blobs.get(wish, { onBytes: (n) => bytes.push(n) }), one);
  assert.deepEqual([seen, bytes.at(-1)], [['/a'], 5]);
});

test('whatever goes wrong has a name, and leaves nothing behind', async (t) => {
  const { at, special, close } = await server(t, { '/wrong': 'jello', '/long': 'hello, world' }), dir = await tempDir(t), blobs = createBlobs({ dir, fetch, patience: 80 });
  special['/500'] = (_q, r) => r.writeHead(500).end();
  special['/cut'] = (_q, r) => { r.writeHead(200, { 'content-length': 5 }); r.write('he'); setTimeout(() => r.destroy(), 10); };
  special['/short'] = (_q, r) => r.writeHead(200).end('he');
  special['/stuck'] = (_q, r) => { r.writeHead(200); r.write('he'); };
  special['/silent'] = () => {};
  const expected = { '/none': 'missing', '/500': 'offline', '/wrong': 'damaged', '/long': 'damaged', '/cut': 'offline', '/short': 'offline', '/stuck': 'offline', '/silent': 'offline' };
  await Promise.all(Object.entries(expected).map(([url, code], i) => assert.rejects(blobs.get({ url: at + url, size: 5, sha256: i === 2 || i === 3 ? print('hello').sha256.replace(/^./, String(i)) : print(`x${i}`).sha256 }), { code }, url)));
  assert.deepEqual(await fs.readdir(dir), []);
  await close();
  await assert.rejects(blobs.get({ url: `${at}/a`, ...print('hello') }), { code: 'offline' });
});

test('a download stops when the last one who wanted it leaves, not earlier', async (t) => {
  const { at, special } = await server(t), blobs = createBlobs({ dir: await tempDir(t), fetch });
  let finish, closed = false;
  special['/slow'] = (_q, r) => { r.writeHead(200); r.write('he'); finish = () => r.end('llo'); r.on('close', () => { closed = true; }); };
  const wish = { url: `${at}/slow`, ...print('hello') }, one = new AbortController(), two = new AbortController();
  const first = blobs.get(wish, { signal: one.signal }), second = blobs.get(wish, { signal: two.signal });
  while (!finish) await tick(5);
  one.abort(new Error('gone')); await assert.rejects(first, /gone/);
  assert.equal(closed, false);
  finish(); await second;

  finish = null; closed = false;
  const other = { url: `${at}/slow`, ...print('other') }, only = new AbortController(), third = blobs.get(other, { signal: only.signal });
  while (!finish) await tick(5);
  only.abort(new Error('gone')); await assert.rejects(third, /gone/);
  while (!closed) await tick(5);
  await assert.rejects(blobs.get(other, { signal: only.signal }), /gone/);
});

test('tidying keeps what was used last, and what is on its way', async (t) => {
  const { at, special } = await server(t, { '/a': 'aaaa', '/b': 'bbbb', '/c': 'cccc' }), dir = path.join(await tempDir(t), 'cache'), blobs = createBlobs({ dir, fetch, keep: 8 });
  await blobs.tidy(); // no folder yet
  const paths = [];
  for (const [i, n] of ['a', 'b', 'c'].entries()) { const file = await blobs.get({ url: `${at}/${n}`, ...print(n.repeat(4)) }); await fs.utimes(file, i, i); paths.push(file); }
  await fs.writeFile(path.join(dir, 'left.1.part'), 'x');
  let finish;
  special['/d'] = (_q, r) => { r.writeHead(200); r.write('dd'); finish = () => r.end('dd'); };
  const running = blobs.get({ url: `${at}/d`, ...print('dddd') });
  while (!finish) await tick(5);
  await tick(20);
  await blobs.tidy();
  const names = await fs.readdir(dir);
  assert.ok(!names.includes('left.1.part')); assert.ok(names.some((n) => n.endsWith('.part')));
  assert.ok(!names.includes(path.basename(paths[0]))); assert.ok(names.includes(path.basename(paths[2])));
  finish(); await running;
});

// ---- catalog ----
test('the catalog address has to be safe', () => {
  for (const good of ['https://a.example/catalog/v1/catalog.json', 'http://localhost:1/c', 'http://127.0.0.1/c']) checkedAddress(good);
  for (const bad of ['http://a.example/c', 'file:///c', 'http://localhost.evil.example/c']) assert.throws(() => checkedAddress(bad), /needs https/);
  assert.throws(() => checkedAddress(''));
});

test('the catalog is fetched, asked about cheaply, and remembered offline', async (t) => {
  const { at, files, seen, close } = await server(t), file = path.join(await tempDir(t), 'catalog.json'), address = `${at}/catalog/v1/catalog.json`;
  offer(files, packOf('fern'));
  const make = () => createCatalog({ address, file, fetch, warn: quiet });
  const one = make(); await one.open();
  assert.deepEqual([one.characters(), one.online()], [[], null]);
  assert.deepEqual(await Promise.all([one.refresh(), one.refresh()]), [true, true]);
  assert.equal(seen.length, 1);
  assert.equal(one.find('fern').name, 'Fern');
  assert.deepEqual(one.categories(), { one: 'One' });
  assert.equal(one.url('packs/a'), `${at}/packs/a`);
  assert.equal(one.url('#download'), `${at}/#download`);
  assert.equal(one.app(), null);
  assert.equal(await one.refresh(), true); // 304
  offer(files, packOf('fern'), packOf('moss'));
  await one.refresh();
  assert.equal(one.characters().length, 2);
  await close();
  const two = make(); await two.open();
  assert.equal(await two.refresh(), false);
  assert.deepEqual([two.characters().length, two.online()], [2, false]);
});

test('a bad catalog never replaces a good one', async (t) => {
  const { at, files, special } = await server(t), dir = await tempDir(t), file = path.join(dir, 'catalog.json'), warnings = [];
  offer(files, packOf('fern'));
  const catalog = createCatalog({ address: `${at}/catalog/v1/catalog.json`, file, fetch, warn: (...w) => warnings.push(w.join(' ')) });
  await catalog.refresh();
  for (const body of ['{"schema":', '{"schema":2,"characters":[]}', ' '.repeat(4e6 + 1)]) { files['/catalog/v1/catalog.json'] = body; assert.equal(await catalog.refresh(), false); assert.equal(catalog.characters().length, 1); }
  special['/catalog/v1/catalog.json'] = (_q, r) => r.writeHead(500).end();
  assert.equal(await catalog.refresh(), false);
  delete special['/catalog/v1/catalog.json'];
  files['/catalog/v1/catalog.json'] = JSON.stringify({ ...catalogOf(packOf('fern')), characters: [packOf('fern').entry, { id: 'odd' }] });
  assert.equal(await catalog.refresh(), true);
  assert.ok(warnings.some((w) => w.includes('odd')));
  await fs.writeFile(file, '{"etag":5,"raw":{"schema":1,"characters":[]}}'); await catalog.open(); // no usable etag
  await fs.rm(dir, { recursive: true });
  assert.equal(await catalog.refresh(), true, 'not being able to save is no reason to fail');
  assert.ok(warnings.some((w) => w.includes('was not saved')));
});

// ---- installer ----
async function shop(t, ...packs) {
  const web = await server(t), dir = await tempDir(t);
  offer(web.files, ...packs);
  const catalog = createCatalog({ address: `${web.at}/catalog/v1/catalog.json`, file: path.join(dir, 'catalog.json'), fetch, warn: quiet });
  await catalog.refresh();
  const library = createLibrary({ dir: path.join(dir, 'characters'), warn: quiet }); await library.scan();
  let changes = 0;
  const installer = createInstaller({ catalog, library, blobs: createBlobs({ dir: path.join(dir, 'downloads'), fetch, patience: 500 }), warn: quiet, onChange: () => { changes++; } });
  web.seen.length = 0;
  return { ...web, dir, catalog, library, installer, changes: () => changes };
}

test('installing fetches one pack, all of it, and nobody else', async (t) => {
  const { installer, library, seen, changes } = await shop(t, packOf('fern'), packOf('moss'));
  assert.equal(installer.job('fern'), undefined);
  assert.deepEqual(await Promise.all([installer.install('fern'), installer.install('fern')]), [true, true]);
  assert.ok(library.has('fern'));
  assert.equal(seen.length, 6);
  assert.ok(seen.every((u) => u.startsWith('/packs/fern/1.0.0/')));
  assert.ok(changes() > 2);
  assert.equal(await installer.install('nobody'), false);
});

test('looking first and installing then fetches nothing twice', async (t) => {
  const { installer, seen } = await shop(t, packOf('fern'));
  for (const name of ['thumb.webp', 'manifest.json', 'scene.svg']) await installer.preview('fern', name);
  await installer.install('fern');
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(await installer.preview('nobody', 'thumb.webp'), null);
});

test('after a failure the job says why, and the next try fetches only the rest', async (t) => {
  const { installer, library, special, seen } = await shop(t, packOf('fern')), model = '/packs/fern/1.0.0/model.iki';
  special[model] = (_q, r) => { setTimeout(() => r.writeHead(500).end(), 60); };
  assert.equal(await installer.install('fern'), false);
  const { state, message } = installer.job('fern');
  assert.equal(state, 'failed'); assert.match(message, /connection was lost/);
  assert.equal(library.has('fern'), false);
  delete special[model]; seen.length = 0;
  assert.equal(await installer.install('fern'), true);
  assert.deepEqual(seen, [model]);
  assert.equal(installer.job('fern'), undefined);
});

test('cancelling is not a failure', async (t) => {
  const { installer, library, special } = await shop(t, packOf('fern'));
  let asked = false;
  special['/packs/fern/1.0.0/model.iki'] = () => { asked = true; };
  const work = installer.install('fern');
  while (!asked) await tick(5);
  assert.equal(installer.job('fern').state, 'downloading');
  installer.cancel('fern'); installer.cancel('nobody');
  assert.equal(await work, false);
  assert.deepEqual([installer.job('fern'), library.has('fern')], [undefined, false]);
});

test('packs that contradict the catalog are refused', async (t) => {
  const future = packOf('oak', { runtime: 9 }), liar = packOf('reed'), swapped = packOf('sage'), { texts } = packOf('thyme');
  liar.entry.size++;
  swapped.texts['manifest.json'] = texts['manifest.json'];
  const again = { ...swapped.pack, files: { ...swapped.pack.files, 'manifest.json': print(texts['manifest.json']) } };
  Object.assign(swapped, { json: JSON.stringify(again) });
  Object.assign(swapped.entry, { pack: print(swapped.json), size: Object.values(again.files).reduce((n, f) => n + f.size, 0) });
  const { installer, library } = await shop(t, future, liar, swapped);
  for (const id of ['oak', 'reed', 'sage']) {
    assert.equal(await installer.install(id), false, id);
    assert.match(installer.job(id).message, /damaged/);
  }
  assert.deepEqual(library.list(), []);
});

test('every kind of trouble has a sentence', () => {
  const said = ['ENOSPC', 'damaged', 'missing', 'offline', 'other'].map((code) => explain({ code }));
  assert.equal(new Set(said).size, 5);
});

// ---- library ----
test('characters are added, listed, verified, replaced and removed', async (t) => {
  const dir = await tempDir(t), home = path.join(dir, 'characters'), warnings = [], library = createLibrary({ dir: home, warn: (...w) => warnings.push(w) });
  await library.scan();
  const fern = packOf('fern'), moss = packOf('moss'), newer = packOf('fern', { version: '1.1.0' });
  await library.add(moss.pack, await filesOf(path.join(dir, 'm'), moss)); await library.add(fern.pack, await filesOf(path.join(dir, 'f'), fern));
  assert.deepEqual(library.list().map((c) => c.id), ['fern', 'moss']);
  assert.equal(library.file('fern', 'model.iki'), path.join(home, 'fern', 'model.iki'));
  assert.equal(library.file('fern', '../../x'), null); assert.equal(library.file('oak', 'model.iki'), null);
  await library.add(newer.pack, await filesOf(path.join(dir, 'n'), newer));
  assert.equal(library.get('fern').pack.version, '1.1.0');
  assert.deepEqual((await fs.readdir(home)).sort(), ['fern', 'moss']);

  const again = createLibrary({ dir: home, warn: quiet }); await again.scan();
  assert.deepEqual(again.list().map((c) => [c.id, c.version]), [['fern', '1.1.0'], ['moss', '1.0.0']]);
  assert.equal(await again.verify('fern'), true);
  await fs.writeFile(path.join(home, 'fern/model.iki'), 'x'.repeat(newer.pack.files['model.iki'].size)); // same size, other content
  assert.equal(await again.verify('fern'), false);
  assert.equal(again.has('fern'), false);
  await again.remove('moss'); await again.remove('moss');
  assert.deepEqual(await fs.readdir(home), ['fern']);
});

test('a computer that went off halfway finds everything whole', async (t) => {
  const dir = await tempDir(t), home = path.join(dir, 'c'), fern = packOf('fern'), warnings = [], library = createLibrary({ dir: home, warn: (...w) => warnings.push(w.join(' ')) });
  await library.scan(); await library.add(fern.pack, await filesOf(path.join(dir, 'f'), fern));
  await fs.rename(path.join(home, 'fern'), path.join(home, '.old-fern')); // between the two renames of an update
  for (const junk of ['.new-moss-1', '.gone-1', '.old-moss', 'moss', 'oak']) await fs.mkdir(path.join(home, junk));
  const future = packOf('oak', { runtime: 9 }); await filesOf(path.join(home, 'oak'), future); await fs.writeFile(path.join(home, 'oak/pack.json'), future.json);
  await library.scan();
  assert.deepEqual(library.list().map((c) => c.id), ['fern']);
  assert.deepEqual((await fs.readdir(home)).sort(), ['fern', 'moss', 'oak']);
  assert.ok(warnings.some((w) => w.includes('newer version')));
});

test('an update that fails keeps the old version', async (t) => {
  const dir = await tempDir(t), home = path.join(dir, 'c'), fern = packOf('fern'), newer = packOf('fern', { version: '2.0.0' }), library = createLibrary({ dir: home, warn: quiet });
  await library.scan(); await library.add(fern.pack, await filesOf(path.join(dir, 'f'), fern));
  const sources = await filesOf(path.join(dir, 'n'), newer); await fs.rm(sources['scene.svg']);
  await assert.rejects(library.add(newer.pack, sources));
  assert.equal(library.get('fern').pack.version, '1.0.0');
  assert.deepEqual(await fs.readdir(home), ['fern']);
  const liar = packOf('moss'); liar.pack.id = 'oak';
  await assert.rejects(library.add(liar.pack, await filesOf(path.join(dir, 'l'), liar)), /another pack/);
});
