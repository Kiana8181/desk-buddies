import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armPaths, createDesk, deskMarkup } from './desk.js';
import { fakeClock } from '../../tests/help/clock.js';

const characters = new URL('../../characters/', import.meta.url);
const read = (id) => JSON.parse(fs.readFileSync(new URL(`${id}/manifest.json`, characters), 'utf8'));
for (const { name: id } of fs.readdirSync(characters, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const manifest = read(id);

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
  const svg = deskMarkup({ ...read('rowan').desk, accent: '#B56FC0' });
  for (const part of ['keys', 'mat', 'glow']) assert.ok(svg.includes(`fill="url(#dk-b56fc0-${part})"`));
});

test('missing or invalid accents use the default', () => {
  const { desk } = read('rowan');
  const fallback = deskMarkup({ ...desk, accent: undefined });
  assert.ok(fallback.includes('fill="url(#dk-9eaf8b-mat)"'));
  assert.equal(deskMarkup({ ...desk, accent: '" onload="alert()' }), fallback);
});

function setup(t, desk = read('rowan').desk) {
  const clock = fakeClock(t);
  let writes = 0;
  const parts = new Map(Array.from(deskMarkup(desk).matchAll(/data-p="([^"]+)"/g), ([, part]) => {
    const attributes = {}, style = {};
    return [part, { dataset: { p: part }, attributes, style: new Proxy(style, { set(o, k, v) { writes++; o[k] = v; return true; } }), setAttribute(k, v) { writes++; attributes[k] = v; } }];
  }));
  const buddy = createDesk({ querySelectorAll: () => parts.values() }, desk);
  const run = (n, ms = 16) => { for (let i = 0; i < n; i++) { clock.step(ms); buddy.draw(performance.now()); } };
  return { clock, parts, buddy, run, writes: () => writes };
}

test('a press and release between frames still lights the key and shows the typing hand', (t) => {
  const { clock, parts, buddy, run } = setup(t);
  clock.step(2); buddy.send({ type: 'keyDown' });
  clock.step(2); buddy.send({ type: 'keyUp' });
  run(1, 12);
  assert.equal(buddy.inspect().heldKeys, 0);
  assert.equal(parts.get('lit').style.opacity, 1);
  assert.equal(parts.get('typing').style.display, '');
  assert.equal(parts.get('grip').style.display, 'none');
  run(200); // it goes back under the desk
  assert.equal(parts.get('typing').style.display, 'none');
  assert.equal(parts.get('grip').style.display, '');
});

test('a desk where nothing moves writes nothing to the page', (t) => {
  const { buddy, run, writes } = setup(t);
  run(120);
  const settled = writes();
  run(60);
  assert.equal(writes(), settled);
  buddy.send({ type: 'pointerMove', x: 1, y: 0 });
  run(1);
  assert.ok(writes() > settled);
});

test('asleep: zzz, few pictures; the first key wakes it', (t) => {
  const { clock, parts, buddy, run } = setup(t);
  run(1); assert.equal(parts.get('zzz').style.display, 'none');
  clock.step(20_000); run(1);
  assert.equal(parts.get('zzz').style.display, '');
  assert.equal(buddy.inspect().mood, 'sleepy');
  assert.equal(buddy.rest(performance.now()), 100);
  buddy.send({ type: 'keyDown' });
  assert.equal(buddy.rest(performance.now()), 0);
  run(1); assert.equal(parts.get('zzz').style.display, 'none');
});

test('sleeves follow the clothes, and a click presses the mouse', (t) => {
  const { parts, buddy, run } = setup(t);
  run(1);
  const before = parts.get('mouseCloth').attributes.d, hand = parts.get('mouseHand').attributes.transform;
  buddy.sew(([x, y]) => () => [x + 30, y]);
  buddy.send({ type: 'buttonDown' });
  run(1);
  assert.notEqual(parts.get('mouseCloth').attributes.d, before);
  assert.notEqual(parts.get('mouseHand').attributes.transform, hand);
});
