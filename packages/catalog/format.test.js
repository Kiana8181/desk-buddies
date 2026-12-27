import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, isId, isVersion, megabytes, packPath, packSize, parseCatalog, parseManifest, parsePack } from './format.js';
import { catalogOf, manifestOf, packOf } from '../../tests/help/pack.js';

test('ids and versions are safe to use as folder names', () => {
  for (const good of ['rowan', 'a', 'buddy-2']) assert.ok(isId(good), good);
  for (const bad of ['', 'Rowan', '../x', 'a/b', '2x', 'x'.repeat(41), null, 5]) assert.ok(!isId(bad), String(bad));
  for (const good of ['0.0.1', '10.20.30']) assert.ok(isVersion(good), good);
  for (const bad of ['1.0', '01.0.0', '1.0.0-beta', '1.0.0/..', null]) assert.ok(!isVersion(bad), String(bad));
  assert.equal(packPath('rowan', '1.0.0', 'pack.json'), 'packs/rowan/1.0.0/pack.json');
});

test('versions are compared as numbers', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0);
  assert.ok(compareVersions('1.0.0', '1.0.1') < 0);
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
});

test('a manifest keeps only what is known', () => {
  const reach = { typing: [300, 500], mouse: 800, extra: 1 };
  const m = parseManifest(manifestOf('fern', { script: 'alert(1)', desk: { ...manifestOf().desk, reach } }));
  assert.equal(m.script, undefined);
  assert.deepEqual(m.desk.reach, { typing: [300, 500], mouse: 800 });
  assert.equal('reach' in parseManifest(manifestOf()).desk, false);
});

test('a manifest cannot smuggle anything into the drawing', () => {
  const { desk } = manifestOf(), evil = '"/><script>alert(1)</script>';
  const bad = {
    id: { id: '../up' }, version: { version: '1' }, runtime: { runtime: 0 }, name: { name: ' ' }, about: { about: 'a\u0000b' }, category: { category: 'No' },
    model: { model: 'https://x/model.iki' }, picture: { picture: '../a.webp' }, 'scene.sky': { scene: { sky: ['#111111', evil, '#222222'], light: '#ffffff' } },
    'scene.light': { scene: { sky: ['#111111', '#111111', '#222222'], light: 'red' } },
    'desk.colors.skin': { desk: { ...desk, colors: { ...desk.colors, skin: evil } } }, 'desk.accent': { desk: { ...desk, accent: evil } },
    'desk.seams.type': { desk: { ...desk, seams: { ...desk.seams, type: [[1, 2], [3, evil], [5, 6]] } } },
    'desk.reach': { desk: { ...desk, reach: { typing: [500, 300], mouse: 1 } } },
  };
  for (const [what, changes] of Object.entries(bad)) assert.throws(() => parseManifest(manifestOf('fern', changes)), new RegExp(`manifest: ${what}`), what);
  for (const raw of [null, [], 'text', {}, { scene: {}, desk: {} }]) assert.throws(() => parseManifest(raw), /manifest: id/);
});

test('a pack names exactly the known files, with believable sizes', () => {
  const { pack } = packOf('fern');
  assert.deepEqual(parsePack({ ...pack, note: 1 }, { id: 'fern', version: '1.0.0' }), pack);
  assert.equal(packSize(pack), Object.values(pack.files).reduce((n, f) => n + f.size, 0));
  assert.throws(() => parsePack(pack, { id: 'moss' }), /pack: id/);
  assert.throws(() => parsePack(pack, { version: '2.0.0' }), /pack: version/);
  assert.throws(() => parsePack({ ...pack, files: { ...pack.files, 'run.js': pack.files['thumb.webp'] } }), /pack: files/);
  assert.throws(() => parsePack({ ...pack, files: { ...pack.files, 'model.iki': { size: 1e9, sha256: 'x' } } }), /pack: model.iki/);
  for (const raw of [null, {}]) assert.throws(() => parsePack(raw), /pack: id; pack: version; pack: runtime; pack: files/);
});

test('one bad entry does not hide the others', () => {
  const fern = packOf('fern'), moss = packOf('moss'), raw = catalogOf(fern, moss, fern);
  raw.characters.push({ ...fern.entry, id: 'BAD' }, null);
  raw.categories = { one: 'One', 'Not an id': 'x', two: 7 };
  const { characters, skipped, categories } = parseCatalog(raw);
  assert.deepEqual(characters.map((c) => c.id), ['fern', 'moss']);
  assert.deepEqual(skipped, ['fern', 'BAD', '#4']);
  assert.deepEqual(categories, { one: 'One' });
  assert.deepEqual(parseCatalog({ schema: 1, characters: [] }).categories, {});
});

test('the catalog may name the newest app', () => {
  assert.equal(parseCatalog({ schema: 1, characters: [], app: '1.2.0' }).app, '1.2.0');
  for (const app of [undefined, 'latest', '1.2', 7, 'https://a.example']) assert.equal(parseCatalog({ schema: 1, characters: [], app }).app, null);
});

test('a catalog of another kind is refused as a whole', () => {
  for (const raw of [null, {}, { schema: 2, characters: [] }]) assert.throws(() => parseCatalog(raw), /schema 1 expected/);
  for (const characters of ['x', new Array(5001).fill(null)]) assert.throws(() => parseCatalog({ schema: 1, characters }), /catalog: characters/);
});

test('sizes read like on the website', () => assert.equal(megabytes(1_084_000), '1.08 MB'));
