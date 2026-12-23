import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SIZES, cleanSettings, fitInside, readCharacters, resizeAround } from './settings.js';

const known = { rowan: 'Rowan', willow: 'Willow' };
const screen = { x: 0, y: 30, width: 1440, height: 800 };

test('broken or unknown settings fall back to safe values', () => {
  const defaults = { character: 'rowan', size: 'medium', x: null, y: null };
  for (const bad of [null, 'text', [], { character: '../../etc', size: 'constructor', x: 'left', y: 3 }]) {
    assert.deepEqual(cleanSettings(bad, known), defaults);
  }
});

test('valid settings survive', () => {
  const saved = { character: 'rowan', size: 'large', x: -200, y: 40 };
  assert.deepEqual(cleanSettings(saved, known), saved);
});

test('a character that no longer exists becomes one that does', () => {
  assert.equal(cleanSettings({ character: 'tansy', size: 'small', x: 1, y: 2 }, known).character, 'rowan');
});

test('every good folder in characters/ is found, and a broken one is skipped', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buddies-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  t.mock.method(console, 'error', () => {});
  for (const [id, text] of [['willow', '{"name":"Willow"}'], ['broken', '{"name":'], ['Bad Name', '{"name":"X"}']]) {
    fs.mkdirSync(path.join(dir, id));
    fs.writeFileSync(path.join(dir, id, 'manifest.json'), text);
  }
  fs.mkdirSync(path.join(dir, 'empty'));
  assert.deepEqual(readCharacters(dir), { willow: 'Willow' });
});

test('a buddy on an unplugged monitor comes back into view', () => {
  const b = fitInside({ x: 3000, y: -500, ...SIZES.medium }, screen);
  assert.deepEqual([b.x, b.y], [1180, 30]);
});

test('resizing keeps the bottom centre in place', () => {
  const b = resizeAround({ x: 100, y: 100, ...SIZES.medium }, SIZES.large);
  assert.equal(b.x + b.width / 2, 230);
  assert.equal(b.y + b.height, 400);
});
