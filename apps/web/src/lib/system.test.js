import test from 'node:test';
import assert from 'node:assert/strict';
import { macChip, systemOf } from './system.js';

test('computers are recognized, phones and tablets are left alone', () => {
  const of = (inside, maxTouchPoints) => systemOf({ userAgent: `Mozilla/5.0 (${inside}) AppleWebKit/605.1.15`, maxTouchPoints });
  assert.equal(of('Macintosh; Intel Mac OS X 10_15_7'), 'Mac');
  assert.equal(of('Windows NT 10.0; Win64; x64', 10), 'Win');
  assert.equal(of('X11; Linux x86_64'), 'Linux');
  assert.equal(of('Macintosh; Intel Mac OS X 10_15_7', 5), null, 'an iPad');
  for (const other of ['iPhone; CPU iPhone OS 18_0 like Mac OS X', 'Linux; Android 15; Pixel 9', 'X11; CrOS x86_64 14541.0.0']) assert.equal(of(other), null, other);
});

test('the chip of a Mac is only named when the browser really knows it', async () => {
  const says = (architecture) => ({ getHighEntropyValues: async () => ({ architecture }) });
  assert.equal(await macChip(says('arm')), 'arm');
  assert.equal(await macChip(says('x86')), 'x86');
  assert.equal(await macChip(says('')), null);
  assert.equal(await macChip(undefined), null);
  assert.equal(await macChip({ getHighEntropyValues: async () => { throw new Error('no'); } }), null);
});
