import test from 'node:test';
import assert from 'node:assert/strict';
import { buddyMarkup, createPlayer } from './player.js';
import { deskMarkup } from './desk.js';
import { connectBrowser } from './browser.js';
import { fakeClock } from '../../tests/help/clock.js';
import { manifestOf } from '../../tests/help/pack.js';

const manifest = manifestOf();
function page() {
  const canvas = { style: { visibility: 'hidden' } }, img = { style: {} };
  const parts = Array.from(deskMarkup(manifest.desk).matchAll(/data-p="([^"]+)"/g), ([, p]) => ({ dataset: { p }, style: {}, setAttribute() {} }));
  return { canvas, img, root: { querySelector: (s) => ({ canvas, img, svg: { querySelectorAll: () => parts } })[s] } };
}
function body() {
  const made = { drawn: 0, destroyed: 0, draw() { made.drawn++; }, destroy() { made.destroyed++; }, follow: (v) => () => v };
  return made;
}

test('the markup is complete without a script, and can offer several sizes', () => {
  assert.match(buddyMarkup(manifest, '/p.webp'), /<img src="\/p\.webp" alt=""/);
  assert.match(buddyMarkup(manifest, '/p.webp', { srcset: '/a.webp 440w', sizes: '50vw' }), /srcset="\/a\.webp 440w" sizes="50vw"/);
});

test('the model replaces the picture once, and moves with the desk', async (t) => {
  const clock = fakeClock(t), { root, canvas, img } = page(), live = body();
  let asked = 0;
  const player = createPlayer(root, manifest, { calm: true, loadBody: async () => ({ createIkiBody: async (c, url, desk, { calm }) => { asked++; assert.deepEqual([c, url, calm], [canvas, '/m.iki', true]); return live; } }) });
  assert.deepEqual(await Promise.all([player.load('/m.iki'), player.load('/m.iki')]), [true, true]);
  assert.equal(asked, 1);
  assert.deepEqual([canvas.style.visibility, img.style.visibility], ['', 'hidden']);
  const before = live.drawn;
  clock.step();
  assert.equal(live.drawn, before + 1);
  player.send({ type: 'keyDown' });
  assert.equal(player.inspect().heldKeys, 1);
});

test('pause: no pictures, no timers, no key left held down', (t) => {
  const clock = fakeClock(t), player = createPlayer(page().root, manifest);
  clock.step();
  player.send({ type: 'keyDown' });
  player.pause();
  assert.equal(clock.waiting(), 0);
  assert.equal(player.inspect().heldKeys, 0);
  player.send({ type: 'keyDown' });
  assert.equal(clock.waiting(), 0, 'an event does not wake a hidden buddy');
  player.resume();
  assert.equal(clock.waiting(), 1);
  player.destroy(); player.resume();
  assert.equal(clock.waiting(), 0);
});

test('a model that fails leaves the picture and may be tried again', async (t) => {
  fakeClock(t); t.mock.method(console, 'warn', () => {});
  const { root, canvas } = page();
  let works = false;
  const player = createPlayer(root, manifest, { loadBody: async () => { if (!works) throw new Error('no WebGL'); return { createIkiBody: async () => body() }; } });
  assert.equal(await player.load('/m.iki'), false);
  assert.equal(canvas.style.visibility, 'hidden');
  works = true;
  assert.equal(await player.load('/m.iki'), true);
});

test('a model that arrives after its page moved on is given back', async (t) => {
  fakeClock(t);
  const live = body(), player = createPlayer(page().root, manifest, { loadBody: async () => ({ createIkiBody: async () => live }) });
  const loading = player.load('/m.iki');
  player.destroy();
  assert.equal(await loading, false);
  assert.equal(live.destroyed, 1);
});

test('page events become the small vocabulary, without the key', (t) => {
  const listeners = new Map(), saved = globalThis.addEventListener;
  Object.assign(globalThis, { addEventListener: (type, f, { signal }) => { assert.ok(signal); listeners.set(type, f); }, innerWidth: 200, innerHeight: 100 });
  t.after(() => { globalThis.addEventListener = saved; delete globalThis.innerWidth; delete globalThis.innerHeight; });
  const heard = [];
  connectBrowser({ send: (e) => heard.push(e) }, { signal: new AbortController().signal });
  listeners.get('keydown')({ key: 's', repeat: false }); listeners.get('keydown')({ key: 's', repeat: true });
  listeners.get('pointermove')({ clientX: 200, clientY: 50 });
  for (const type of ['keyup', 'pointerdown', 'pointerup', 'pointercancel', 'blur']) listeners.get(type)({});
  assert.deepEqual(heard, [{ type: 'keyDown' }, { type: 'pointerMove', x: 1, y: 0 }, { type: 'keyUp' }, { type: 'buttonDown' }, { type: 'buttonUp' }, { type: 'release' }, { type: 'release' }]);
  connectBrowser.call(null, { send() {} }, { signal: new AbortController().signal });
});
