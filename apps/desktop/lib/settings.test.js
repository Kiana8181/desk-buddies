import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SIZES, cleanSettings, fitInside, openSettings, resizeAround, startBounds } from './settings.js';
import { tempDir } from '../../../tests/help/pack.js';

const area = { x: 0, y: 30, width: 1440, height: 800 };
const screen = { getPrimaryDisplay: () => ({ workArea: area }), getDisplayMatching: () => ({ workArea: area }) };
const DEFAULTS = { character: null, size: 'medium', x: null, y: null, typing: true, startup: null };

test('broken or unknown settings fall back to safe values', () => {
  for (const bad of [null, 'text', [], { character: '../../etc', size: 'constructor', x: 'left', y: 3, typing: 'no', startup: 1 }]) assert.deepEqual(cleanSettings(bad), DEFAULTS);
});

test('valid settings survive', () => {
  const saved = { character: 'rowan', size: 'large', x: -200, y: 40, typing: false, startup: false };
  assert.deepEqual(cleanSettings(saved), saved);
});

test('a buddy on an unplugged monitor comes back into view', () => {
  const b = fitInside({ x: 3000, y: -500, ...SIZES.medium }, area);
  assert.deepEqual([b.x, b.y], [1180, 30]);
});

test('resizing keeps the bottom centre in place', () => {
  const b = resizeAround({ x: 100, y: 100, ...SIZES.medium }, SIZES.large);
  assert.equal(b.x + b.width / 2, 230);
  assert.equal(b.y + b.height, 400);
});

test('it starts in the corner, or where it was', () => {
  assert.deepEqual(startBounds(DEFAULTS, screen), { ...SIZES.medium, x: 1440 - 260 - 16, y: 530 });
  assert.deepEqual(startBounds({ size: 'small', x: 50, y: 5000 }, screen), { ...SIZES.small, x: 50, y: 830 - 208 });
});

test('changes count at once and the last one is what stays on disk', async (t) => {
  const file = path.join(await tempDir(t), 'settings.json'), settings = await openSettings(file);
  assert.deepEqual(settings.get(), DEFAULTS);
  settings.set({ size: 'small' }); settings.set({ size: 'large' }); settings.set({ character: 'rowan' });
  assert.equal(settings.get().size, 'large');
  await settings.saved();
  assert.deepEqual((await openSettings(file)).get(), { ...DEFAULTS, size: 'large', character: 'rowan' });
  await fs.writeFile(file, '{"size":');
  assert.deepEqual((await openSettings(file)).get(), DEFAULTS);
});

test('a disk that refuses is reported and does not stop the app', async (t) => {
  const warnings = [], settings = await openSettings(path.join(await tempDir(t), 'missing', 'settings.json'), { warn: (...w) => warnings.push(w) });
  await settings.set({ size: 'small' });
  assert.equal(settings.get().size, 'small');
  assert.equal(warnings.length, 1);
});
