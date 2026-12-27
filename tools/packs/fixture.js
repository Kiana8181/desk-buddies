// A crowd for testing: node tools/packs/fixture.js <empty folder> [how many]. Never published.
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, readSite } from './source.js';

export async function makeCrowd(to, count = 100) {
  const from = path.join(ROOT, 'characters'), site = await readSite(from), models = ['rowan', 'maomao', 'zhongli'], categories = Object.keys(site.categories);
  for (let i = 0; i < count; i++) {
    const model = models[i % 3], id = i < 3 ? model : `buddy-${String(i + 1).padStart(3, '0')}`;
    await fs.cp(path.join(from, model), path.join(to, id), { recursive: true });
    if (i < 3) continue;
    const file = path.join(to, id, 'manifest.json'), manifest = JSON.parse(await fs.readFile(file, 'utf8'));
    await fs.writeFile(file, JSON.stringify({ ...manifest, id, name: `Buddy ${i + 1}`, category: categories[i % categories.length] }));
  }
  await fs.copyFile(path.join(from, 'site.json'), path.join(to, 'site.json'));
}

if (import.meta.main) await makeCrowd(path.resolve(process.argv[2]), Number(process.argv[3] ?? 100));
