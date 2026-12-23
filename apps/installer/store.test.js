import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from './store.js';

const folder = async (t) => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'store-')); t.after(() => fs.rm(d, { recursive: true })); return d; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('two requests at once share one build, and later ones reuse the file', async (t) => {
  const store = await createStore({ dir: await folder(t), keep: 1e6 });
  let builds = 0;
  const build = async (out) => { builds++; await wait(20); await fs.writeFile(out, 'x'); };
  await Promise.all([store.get('a', build), store.get('a', build)]);
  await store.get('a', build);
  assert.equal(builds, 1);
});

test('a failed build leaves nothing behind and can be tried again', async (t) => {
  const dir = await folder(t), store = await createStore({ dir, keep: 1e6 });
  await assert.rejects(store.get('a', async (out) => { await fs.writeFile(out, 'half'); throw new Error('no'); }));
  assert.deepEqual(await fs.readdir(dir), []);
  await store.get('a', (out) => fs.writeFile(out, 'whole'));
  assert.deepEqual(await fs.readdir(dir), ['a']);
});

test('old files make room, builds wait their turn, and a full waiting room says so', async (t) => {
  const dir = await folder(t), store = await createStore({ dir, keep: 25, atOnce: 1, waitingRoom: 1 });
  let now = 0, most = 0;
  const build = async (out) => { most = Math.max(most, ++now); await wait(20); await fs.writeFile(out, '0123456789'); now--; };
  const [a, b, c] = await Promise.allSettled(['a', 'b', 'c'].map(async (n, i) => { await wait(i * 4); return store.get(n, build); }));
  assert.deepEqual([a.status, b.status, c.reason?.busy, most], ['fulfilled', 'fulfilled', true, 1]);
  await store.get('c', build);
  assert.deepEqual((await fs.readdir(dir)).sort(), ['b', 'c']);
});
