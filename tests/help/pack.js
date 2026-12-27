// Small but complete packs for tests, without any real artwork.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { packSize } from '../../packages/catalog/format.js';

export const print = (data) => ({ size: Buffer.byteLength(data), sha256: createHash('sha256').update(data).digest('hex') });
export const quiet = () => {};

export const manifestOf = (id = 'fern', changes = {}) => ({
  id, version: '1.0.0', runtime: 1, name: id[0].toUpperCase() + id.slice(1), role: 'Tester', tagline: 'Hello', about: 'A test.', category: 'one',
  model: 'model.iki', picture: 'picture.webp',
  scene: { sky: ['#111111', '#222222', '#333333'], light: '#ffffff' },
  desk: {
    accent: '#9eaf8b',
    colors: { skin: '#aaaaaa', skinInk: '#aaaaaa', cloth: '#aaaaaa', fold: '#aaaaaa', lining: '#aaaaaa', trim: '#aaaaaa' },
    seams: { type: [[1, 2], [3, 4], [5, 6]], mouse: [[1, 2], [3, 4], [5, 6]] },
  },
  ...changes,
});

export function packOf(id, changes) {
  const manifest = manifestOf(id, changes);
  const texts = { 'manifest.json': JSON.stringify(manifest), 'model.iki': `model of ${id} ${manifest.version}`, 'picture.webp': 'picture', 'scene.svg': '<svg/>', 'thumb.webp': `thumb of ${id}` };
  const pack = { id, version: manifest.version, runtime: manifest.runtime, files: Object.fromEntries(Object.entries(texts).map(([n, t]) => [n, print(t)])) };
  const json = JSON.stringify(pack);
  const entry = { id, version: pack.version, runtime: pack.runtime, name: manifest.name, role: manifest.role, category: manifest.category, color: '#333333', size: packSize(pack), pack: print(json), thumb: pack.files['thumb.webp'] };
  return { manifest, texts, pack, json, entry };
}
export const catalogOf = (...packs) => ({ schema: 1, categories: { one: 'One' }, characters: packs.map((p) => p.entry) });

export async function tempDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'buddies-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }));
  return dir;
}
// The files of a pack on disk, the way finished downloads lie around.
export async function filesOf(dir, { texts }) {
  await fs.mkdir(dir, { recursive: true });
  const sources = {};
  for (const [name, text] of Object.entries(texts)) await fs.writeFile(sources[name] = path.join(dir, name), text);
  return sources;
}
export const tick = (ms = 0) => new Promise((done) => { setTimeout(done, ms); });
