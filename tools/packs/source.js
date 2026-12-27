// Reads the folders in characters/. Everything a pack holds is a committed file, so the same version always
// has the same bytes, whoever builds it.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../root.js';
import { PACK_FILES, isId, packSize, parseManifest } from '../../packages/catalog/format.js';

export { ROOT };
export const charactersDir = () => path.resolve(process.env.CHARACTERS_DIR || path.join(ROOT, 'characters'));
export const buildDir = () => path.resolve(process.env.BUILD_DIR || path.join(ROOT, 'build'));
export const fingerprint = (data) => ({ size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
export const json = (value) => Buffer.from(JSON.stringify(value));

export async function readSite(dir) {
  const { featured, categories } = JSON.parse(await fs.readFile(path.join(dir, 'site.json'), 'utf8'));
  return { featured, categories };
}

export async function readCharacter(dir, id, categories) {
  const files = {};
  for (const name of PACK_FILES) {
    files[name] = await fs.readFile(path.join(dir, id, name)).catch(() => {
      throw new Error(`${id}: ${name} is missing${name === 'thumb.webp' ? '. Make it with: npm run thumbs' : ''}`);
    });
  }
  const manifest = parseManifest(JSON.parse(files['manifest.json'].toString()));
  if (manifest.id !== id) throw new Error(`${id}: the manifest says "${manifest.id}"`);
  if (!Object.hasOwn(categories, manifest.category)) throw new Error(`${id}: "${manifest.category}" is not in site.json`);
  files['manifest.json'] = json(manifest);
  const pack = { id, version: manifest.version, runtime: manifest.runtime, files: Object.fromEntries(PACK_FILES.map((n) => [n, fingerprint(files[n])])) };
  return { manifest, files, pack, packJson: json(pack) };
}

export async function readAll(dir = charactersDir()) {
  const site = await readSite(dir), ids = (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && isId(d.name)).map((d) => d.name).sort();
  const characters = [];
  for (const id of ids) characters.push(await readCharacter(dir, id, site.categories));
  for (const id of site.featured) if (!ids.includes(id)) throw new Error(`site.json features "${id}", who does not exist`);
  return { ...site, characters };
}

// app: the newest version of the app, so that installed ones can say they are old.
export function makeCatalog({ categories, characters }, app) {
  return {
    schema: 1,
    app,
    categories,
    characters: characters.map(({ manifest: m, pack, packJson }) => ({
      id: m.id, version: m.version, runtime: m.runtime, name: m.name, role: m.role, category: m.category, color: m.scene.sky[2],
      size: packSize(pack), pack: fingerprint(packJson), thumb: pack.files['thumb.webp'],
    })),
  };
}
