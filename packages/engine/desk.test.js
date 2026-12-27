import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armPaths, createDesk, deskMarkup } from './desk.js';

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

  test(`${id}: the idle hand, mouse and pad use the character's reach`, () => {
    const { reach } = manifest.desk;
    const svg = deskMarkup(manifest.desk);
    const mouseX = reach?.mouse ?? 826;
    const gripX = reach ? (reach.typing[0] + reach.typing[1]) / 2 : 288;
    assert.ok(svg.includes(`data-p="grip" transform="translate(${gripX} 963)"`));
    assert.ok(svg.includes(`data-p="mouse" transform="translate(${mouseX} 1052)"`));
    assert.ok(svg.includes(`id="desk-mouse-pad" transform="translate(${mouseX - 6} 1054)"`));
  });

  test(`${id}: a sleeve stays sewn to the cloak wherever the hand goes`, () => {
    for (const [name, seam] of Object.entries(manifest.desk.seams)) {
      const start = `M${seam[0].map((n) => n.toFixed(1)).join(' ')}`;
      for (const [x, y] of [[200, 1000], [500, 1090], [870, 1060]]) assert.ok(armPaths(name, seam, x, y).Cloth.startsWith(start));
    }
  });
}

test('a desk accent colors the keycaps, mat and key glow', () => {
  const { desk } = JSON.parse(fs.readFileSync(new URL('rowan/manifest.json', characters), 'utf8'));
  const svg = deskMarkup({ ...desk, accent: '#B56FC0' });
  assert.ok(svg.includes('fill="url(#dk-b56fc0-keys)"'));
  assert.ok(svg.includes('fill="url(#dk-b56fc0-mat)"'));
  assert.ok(svg.includes('fill="url(#dk-b56fc0-glow)"'));
});

test('missing or invalid accents use the default for older character packs', () => {
  const { desk } = JSON.parse(fs.readFileSync(new URL('rowan/manifest.json', characters), 'utf8'));
  const fallback = deskMarkup({ ...desk, accent: undefined });
  assert.ok(fallback.includes('fill="url(#dk-9eaf8b-mat)"'));
  assert.equal(deskMarkup({ ...desk, accent: '" onload="alert()' }), fallback);
});

test('a press and release between frames still lights the key and shows the typing hand', (t) => {
  const { desk } = JSON.parse(fs.readFileSync(new URL('rowan/manifest.json', characters), 'utf8'));
  const parts = new Map(Array.from(deskMarkup(desk).matchAll(/data-p="([^"]+)"/g), ([, part]) => [
    part, { dataset: { p: part }, style: {}, setAttribute() {} },
  ]));
  const originalFrame = Object.getOwnPropertyDescriptor(globalThis, 'requestAnimationFrame');
  let now = 0;
  let draw;
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    configurable: true,
    value(callback) { draw = callback; },
  });
  t.after(() => {
    if (originalFrame) Object.defineProperty(globalThis, 'requestAnimationFrame', originalFrame);
    else delete globalThis.requestAnimationFrame;
  });
  t.mock.method(performance, 'now', () => now);

  const player = createDesk({ querySelectorAll: () => parts.values() }, desk);
  now = 2;
  player.send({ type: 'keyDown' });
  now = 4;
  player.send({ type: 'keyUp' });
  now = 16;
  draw(now);

  assert.equal(player.inspect().heldKeys, 0);
  assert.equal(parts.get('lit').style.opacity, 1);
  assert.equal(parts.get('typing').style.display, '');
  assert.equal(parts.get('grip').style.display, 'none');
});
