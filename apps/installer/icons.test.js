import test from 'node:test';
import assert from 'node:assert/strict';
import { icns, ico, png } from './icons.js';

test('the icons are well-formed containers of PNG pictures', async () => {
  const one = await png(48), windows = await ico(), mac = await icns();
  assert.equal(one.toString('latin1', 1, 4), 'PNG');
  assert.deepEqual([windows.readUInt16LE(2), windows.readUInt16LE(4)], [1, 6]);
  const last = 6 + 16 * 5;
  assert.equal(windows.readUInt32LE(last + 8) + windows.readUInt32LE(last + 12), windows.length);
  assert.equal(windows.toString('latin1', windows.readUInt32LE(last + 12) + 1, windows.readUInt32LE(last + 12) + 4), 'PNG');
  assert.deepEqual([mac.toString('latin1', 0, 4), mac.readUInt32BE(4)], ['icns', mac.length]);
});
