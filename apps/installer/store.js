// Finished files, kept for a while. Two people asking for the same file at once start one build, not two,
// at most two builds run together, and the oldest files go when the folder gets too big.
import fs from 'node:fs/promises';

export async function createStore({ dir, keep, atOnce = 2, waitingRoom = 30 }) {
  await fs.mkdir(dir, { recursive: true });
  for (const f of await fs.readdir(dir)) if (f.endsWith('.part')) await fs.rm(`${dir}/${f}`);
  const running = new Map(), queue = [];
  let busy = 0;

  const turn = () => new Promise((go, fail) => {
    if (busy < atOnce) { busy++; go(); }
    else if (queue.length >= waitingRoom) fail(Object.assign(new Error('Too many builds waiting'), { busy: true }));
    else queue.push(go);
  });
  const done = () => { const next = queue.shift(); if (next) next(); else busy--; };

  async function tidy(newest) {
    const files = await Promise.all((await fs.readdir(dir)).filter((f) => !f.endsWith('.part')).map(async (f) => ({ f, ...(await fs.stat(`${dir}/${f}`)) })));
    let total = files.reduce((n, s) => n + s.size, 0);
    // Somebody may still be downloading a removed file. On Linux an open file stays readable until it is closed.
    for (const { f, size } of files.sort((a, b) => a.mtimeMs - b.mtimeMs)) if (total > keep && f !== newest) { await fs.rm(`${dir}/${f}`, { force: true }); total -= size; }
  }

  async function make(name, build) {
    await turn();
    const part = `${dir}/${name}.part`;
    try {
      await build(part);
      await fs.rename(part, `${dir}/${name}`); // appears only when complete
      await tidy(name);
    } catch (error) { await fs.rm(part, { force: true }); throw error; }
    finally { done(); }
  }

  return {
    async get(name, build) {
      const file = `${dir}/${name}`;
      const there = await fs.utimes(file, new Date(), new Date()).then(() => true, () => false); // also marks it as used
      if (!there) {
        if (!running.has(name)) running.set(name, make(name, build).finally(() => running.delete(name)));
        await running.get(name);
      }
      return file;
    },
  };
}
