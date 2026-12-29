// All characters, straight from the folders the packs are built from. A broken manifest stops the build.
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildDir, readAll } from '../../../../tools/packs/source.js';
import { megabytes, packPath, packSize } from '../../../../packages/catalog/format.js';

const assets = (process.env.ASSETS_URL ?? '').replace(/\/$/, '');
const [all, art] = await Promise.all([
  readAll(),
  fs.readFile(path.join(buildDir(), 'art.json'), 'utf8').then((text) => JSON.parse(text) as Record<string, Record<string, string>>, () => { throw new Error('Run "npm run packs" first'); }),
]);

export const categories: Record<string, string> = all.categories;

export const characters = all.characters.map(({ manifest, pack }) => {
  if (!art[manifest.id]) throw new Error(`No pictures for ${manifest.id}. Run "npm run packs" again.`);
  const file = (name: string) => `${assets}/${packPath(manifest.id, manifest.version, name)}`;
  return {
    ...manifest,
    categoryName: categories[manifest.category],
    size: megabytes(packSize(pack)),
    art: Object.fromEntries(Object.entries(art[manifest.id]).map(([name, address]) => [name, assets + address])) as Record<'wide-400' | 'wide-800' | 'tall-400' | 'tall-800' | 'picture-440' | 'picture-880' | 'buddy-440' | 'typing-440' | 'social', string>,
    files: { model: file('model.iki'), scene: file('scene.svg'), thumb: file('thumb.webp') },
  };
}).sort((a, b) => a.name.localeCompare(b.name));
export type Character = (typeof characters)[number];

export const find = (id: string) => characters.find((c) => c.id === id)!;
export const featured = all.featured.slice(0, 3).map(find) as Character[];
// The gallery starts with the featured ones.
export const gallery = [...featured, ...characters.filter((c) => !featured.includes(c))];
