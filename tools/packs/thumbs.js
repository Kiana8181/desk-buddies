// Draws characters/<id>/thumb.webp for characters that have none: npm run thumbs [-- <id> to draw one again]
import fs from 'node:fs/promises';
import path from 'node:path';
import { isId, parseManifest } from '../../packages/catalog/format.js';
import { thumb } from './pictures.js';
import { charactersDir } from './source.js';

const again = process.argv.slice(2), dir = charactersDir();
for (const { name: id } of (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory() && isId(d.name))) {
  const file = path.join(dir, id, 'thumb.webp');
  if (!again.includes(id) && await fs.access(file).then(() => true, () => false)) continue;
  const read = (name) => fs.readFile(path.join(dir, id, name));
  await fs.writeFile(file, await thumb({ manifest: parseManifest(JSON.parse(await read('manifest.json'))), files: { 'picture.webp': await read('picture.webp') } }));
  console.log(`${id}/thumb.webp`);
}
