import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armPaths, deskMarkup } from './desk.js';

const characters = new URL('../../characters/', import.meta.url);
for (const id of fs.readdirSync(characters).filter((name) => !name.startsWith('.'))) {
  const dir = new URL(`${id}/`, characters);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8'));

  test(`${id}: every file the manifest names exists`, () => {
    for (const file of [manifest.model, manifest.picture, 'scene.svg']) assert.ok(fs.existsSync(new URL(file, dir)), file);
  });

  test(`${id}: the desk is a complete picture before any script runs`, () => {
    const svg = deskMarkup(manifest.desk);
    assert.doesNotMatch(svg, /NaN|undefined/);
    assert.match(svg, /data-p="mouseCloth" d="M/);
    assert.match(svg, /data-p="typing" style="display:none"/); // the idle hand holds the desk instead
  });

  if (manifest.desk.reach) test(`${id}: the idle hand and the mouse stand where the manifest puts them`, () => {
    const svg = deskMarkup(manifest.desk), [from, to] = manifest.desk.reach.typing;
    assert.ok(svg.includes(`data-p="grip" transform="translate(${(from + to) / 2} 963)"`));
    assert.ok(svg.includes(`data-p="mouse" transform="translate(${manifest.desk.reach.mouse} 1052)"`));
  });

  test(`${id}: a sleeve stays sewn to the cloak wherever the hand goes`, () => {
    for (const [name, seam] of Object.entries(manifest.desk.seams)) {
      const start = `M${seam[0].map((n) => n.toFixed(1)).join(' ')}`;
      for (const [x, y] of [[200, 1000], [500, 1090], [870, 1060]]) assert.ok(armPaths(name, seam, x, y).Cloth.startsWith(start));
    }
  });
}
