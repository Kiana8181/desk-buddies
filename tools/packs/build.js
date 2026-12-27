// Makes everything that is published as plain files:
//   build/cdn/catalog/v1/catalog.json, build/cdn/packs/... and build/cdn/art/...
//   build/art.json   for the website: which picture has which address
import fs from 'node:fs/promises';
import path from 'node:path';
import { VERSION } from '../../apps/installer/files.js';
import { CATALOG_PATH, parseCatalog } from '../../packages/catalog/format.js';
import { RECIPE, siteArt } from './pictures.js';
import { ROOT, buildDir, charactersDir, fingerprint, json, makeCatalog, readAll } from './source.js';

// Making pictures is the slow part, so finished ones are kept by the fingerprint of what they were made from.
async function artFor(character, cache) {
  const key = fingerprint(Buffer.from(RECIPE + character.packJson)).sha256, dir = path.join(cache, key);
  const names = await fs.readdir(dir).catch(() => null);
  if (names) return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await fs.readFile(path.join(dir, n))])));
  const art = await siteArt(character), fresh = `${dir}.${process.pid}`;
  await fs.mkdir(fresh, { recursive: true });
  for (const [name, data] of Object.entries(art)) await fs.writeFile(path.join(fresh, name), data);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.rename(fresh, dir);
  return art;
}

export async function build({ from = charactersDir(), to = buildDir(), cache = path.join(ROOT, '.cache/art') } = {}) {
  const all = await readAll(from), cdn = path.join(to, 'cdn'), addresses = {};
  await fs.rm(cdn, { recursive: true, force: true });
  const write = async (file, data) => { const place = path.join(cdn, file); await fs.mkdir(path.dirname(place), { recursive: true }); await fs.writeFile(place, data); };
  for (const character of all.characters) {
    const { id, version } = character.manifest, dir = `packs/${id}/${version}`;
    for (const [name, data] of Object.entries(character.files)) await write(`${dir}/${name}`, data);
    await write(`${dir}/pack.json`, character.packJson);
    addresses[id] = {};
    for (const [name, data] of Object.entries(await artFor(character, cache))) {
      const { name: stem, ext } = path.parse(name), file = `art/${id}/${stem}.${fingerprint(data).sha256.slice(0, 10)}${ext}`;
      await write(file, data);
      addresses[id][stem] = `/${file}`;
    }
  }
  const catalog = makeCatalog(all, VERSION), read = parseCatalog(catalog);
  if (read.skipped.length || read.app !== VERSION) throw new Error('The app would refuse a part of this catalog');
  await write(CATALOG_PATH, json(catalog));
  await fs.writeFile(path.join(to, 'art.json'), json(addresses));
  return { characters: catalog.characters, cdn };
}

if (import.meta.main) {
  const { characters, cdn } = await build();
  console.log(`${characters.length} characters in ${path.relative(process.cwd(), cdn)}`);
  if (characters.length <= 10) for (const c of characters) console.log(`  ${c.id} ${c.version}  ${(c.size / 1e6).toFixed(2)} MB`);
}
