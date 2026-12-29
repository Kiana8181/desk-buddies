import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from './root.js';
import { serve } from './serve.js';
import { makeCrowd } from './packs/fixture.js';
import { bucketStore, folderStore, publish } from './packs/publish.js';
import { siteArt, thumb } from './packs/pictures.js';
import { buildDir, charactersDir, json, makeCatalog, readAll, readCharacter } from './packs/source.js';
import { parseCatalog, parsePack } from '../packages/catalog/format.js';
import { catalogOf, packOf, print, quiet, tempDir } from '../tests/help/pack.js';

test('the real characters make a valid catalog', async () => {
  const all = await readAll(), catalog = parseCatalog(JSON.parse(json(makeCatalog(all, '1.2.3'))));
  assert.equal(catalog.app, '1.2.3');
  assert.deepEqual(catalog.skipped, []);
  assert.equal(catalog.characters.length, all.characters.length);
  for (const { pack, manifest } of all.characters) parsePack(pack, manifest);
  for (const c of catalog.characters) assert.ok(Object.hasOwn(catalog.categories, c.category));
});

test('mistakes in a character are named', async (t) => {
  const dir = path.join(await tempDir(t), 'c'); await makeCrowd(dir, 4);
  assert.equal((await readAll(dir)).characters.length, 4);
  const broken = async (change, message) => { const file = path.join(dir, 'buddy-004/manifest.json'), text = await fs.readFile(file, 'utf8'); await fs.writeFile(file, JSON.stringify({ ...JSON.parse(text), ...change })); await assert.rejects(readAll(dir), message); await fs.writeFile(file, text); };
  await broken({ id: 'other' }, /the manifest says "other"/);
  await broken({ category: 'nothing' }, /is not in site\.json/);
  await fs.rm(path.join(dir, 'buddy-004/scene.svg'));
  await assert.rejects(readCharacter(dir, 'buddy-004', {}), /scene\.svg is missing$/);
  await fs.rm(path.join(dir, 'buddy-004/thumb.webp'));
  await fs.writeFile(path.join(dir, 'buddy-004/scene.svg'), 'x');
  await assert.rejects(readCharacter(dir, 'buddy-004', {}), /npm run thumbs/);
  await fs.rm(path.join(dir, 'rowan'), { recursive: true }); await fs.rm(path.join(dir, 'buddy-004'), { recursive: true });
  await assert.rejects(readAll(dir), /features "rowan"/);
});

test('folders can be chosen from outside', () => {
  const { CHARACTERS_DIR, BUILD_DIR } = process.env;
  try {
    delete process.env.CHARACTERS_DIR; delete process.env.BUILD_DIR;
    assert.deepEqual([charactersDir(), buildDir()], [path.join(ROOT, 'characters'), path.join(ROOT, 'build')]);
    process.env.CHARACTERS_DIR = '/a'; process.env.BUILD_DIR = '/b';
    assert.deepEqual([charactersDir(), buildDir()], ['/a', '/b']);
  } finally { for (const [k, v] of Object.entries({ CHARACTERS_DIR, BUILD_DIR })) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

test('pictures come in the promised sizes', async () => {
  const [character] = (await readAll()).characters, art = await siteArt(character);
  const sizes = Object.fromEntries(await Promise.all(Object.entries(art).map(async ([name, data]) => { const { width, height } = await sharp(data).metadata(); return [name, [width, height]]; })));
  assert.deepEqual(sizes, { 'wide-400.webp': [400, 235], 'wide-800.webp': [800, 470], 'tall-400.webp': [400, 340], 'tall-800.webp': [800, 680], 'picture-440.webp': [440, 440], 'picture-880.webp': [880, 880], 'buddy-440.webp': [440, 508], 'typing-440.webp': [440, 508], 'social.png': [1200, 630] });
  assert.equal((await sharp(await thumb(character)).metadata()).width, 96);
});

// ---- publishing ----
async function built(t, ...packs) {
  const dir = await tempDir(t), write = async (key, data) => { await fs.mkdir(path.dirname(path.join(dir, key)), { recursive: true }); await fs.writeFile(path.join(dir, key), data); };
  await write('catalog/v1/catalog.json', JSON.stringify(catalogOf(...packs)));
  await write('art/fern/wide.1.webp', 'art');
  for (const { pack, json: text, texts } of packs) for (const [name, data] of Object.entries({ ...texts, 'pack.json': text })) await write(`packs/${pack.id}/${pack.version}/${name}`, data);
  return dir;
}

test('publishing sends what is new, and the catalog last of all', async (t) => {
  const to = await tempDir(t), real = folderStore(to), sent = [], store = { ...real, write: (key, ...a) => { sent.push([key, a[1].cache]); return real.write(key, ...a); } };
  assert.deepEqual(await publish({ from: await built(t, packOf('fern')), store, log: quiet }), { sent: 1 });
  assert.equal(sent.at(-1)[0], 'catalog/v1/catalog.json'); assert.match(sent.at(-1)[1], /no-cache/);
  assert.ok(sent.slice(0, -1).every(([, cache]) => cache.includes('immutable')));
  sent.length = 0;
  assert.deepEqual(await publish({ from: await built(t, packOf('fern'), packOf('moss')), store, log: quiet }), { sent: 1 });
  assert.ok(sent.every(([key]) => key.startsWith('packs/moss/') || key.startsWith('catalog/')), 'nobody else is sent again');
});

test('a published version never changes, and a missing file holds the catalog back', async (t) => {
  const to = await tempDir(t), store = folderStore(to), catalog = path.join(to, 'catalog/v1/catalog.json');
  await publish({ from: await built(t, packOf('fern')), store, log: quiet });
  const before = await fs.readFile(catalog, 'utf8');
  await assert.rejects(publish({ from: await built(t, packOf('fern', { name: 'Other' })), store, log: quiet }), /Raise "version"/);
  const from = await built(t, packOf('fern'), packOf('moss'));
  await assert.rejects(publish({ from, store: { ...store, size: async (key) => (key.endsWith('moss/1.0.0/scene.svg') ? null : store.size(key)) }, log: quiet }), /scene\.svg did not arrive/);
  const oak = await built(t, packOf('oak'));
  await assert.rejects(publish({ from: oak, store: { ...store, write: async () => {} }, log: quiet }), /pack\.json did not arrive/);
  assert.equal(await fs.readFile(catalog, 'utf8'), before);
  await assert.rejects(folderStore(to).read('catalog'), { code: 'EISDIR' });
});

test('a bucket is spoken to through the AWS CLI', async () => {
  const objects = new Map(), calls = [];
  const run = async (cmd, [, command, , bucket, , key, ...more]) => {
    calls.push([cmd, command, bucket, key]);
    if (command === 'put-object') { objects.set(key, await fs.readFile(more[1])); return { stdout: '' }; }
    if (key === 'site/forbidden') throw Object.assign(new Error('failed'), { stderr: 'An error occurred (403)' });
    if (!objects.has(key)) throw Object.assign(new Error('failed'), { stderr: command === 'head-object' ? 'An error occurred (404) when calling HeadObject: Not Found' : 'NoSuchKey' });
    if (command === 'get-object') { await fs.writeFile(more[0], objects.get(key)); return { stdout: '' }; }
    return { stdout: JSON.stringify({ ContentLength: objects.get(key).length }) };
  };
  const store = bucketStore('s3://buddies/site/', run);
  assert.deepEqual([await store.read('a'), await store.size('a')], [null, null]);
  await store.write('a', Buffer.from('hello'), { type: 'text/plain', cache: 'no-cache' });
  assert.deepEqual([String(await store.read('a')), await store.size('a')], ['hello', 5]);
  assert.deepEqual(calls[0], ['aws', 'get-object', 'buddies', 'site/a']);
  await assert.rejects(store.size('forbidden'), /failed/);
  await bucketStore('s3://buddies', run).write('b', Buffer.from('x'), {}); assert.ok(objects.has('b'));
});

test('the little server: folders, "has it changed?", missing pages and no way out', async (t) => {
  const dir = await tempDir(t); await fs.mkdir(path.join(dir, 'a')); await fs.writeFile(path.join(dir, 'a/index.html'), 'hi'); await fs.writeFile(path.join(dir, 'b.bin'), 'b');
  const { address, close } = await serve(dir, 0, { before: (q, r) => q.url === '/special' && Boolean(r.end('special')) }); t.after(close);
  const ask = (p, headers) => fetch(address + p, { redirect: 'manual', headers });
  assert.equal((await ask('/a')).headers.get('location'), '/a/');
  const page = await ask('/a/'); assert.equal(await page.text(), 'hi');
  assert.equal((await ask('/a/', { 'if-none-match': page.headers.get('etag') })).status, 304);
  assert.equal((await ask('/b.bin')).headers.get('content-type'), 'application/octet-stream');
  assert.equal((await ask('/%2e%2e%2f%2e%2e%2fetc/passwd')).status, 400);
  assert.equal(await (await ask('/none')).text(), 'Not found');
  await fs.writeFile(path.join(dir, '404.html'), 'lost'); assert.equal(await (await ask('/none')).text(), 'lost');
  assert.equal(await (await ask('/special')).text(), 'special');
  assert.equal(print('x').size, 1);
});
