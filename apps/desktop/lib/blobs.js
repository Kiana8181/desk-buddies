// Downloads files whose size and SHA-256 are known beforehand, and keeps them for a while under that name.
// Looking at a character and then installing it fetches each file once, and so does trying again after a failure.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

let count = 0;
const fail = (code, message) => Object.assign(new Error(message), { code });

export function createBlobs({ dir, fetch, keep = 40e6, patience = 20_000 }) {
  const running = new Map(); // sha256 -> { promise, listeners, users, stop }
  const nameOf = (sha256) => path.join(dir, sha256);

  async function download({ url, size, sha256 }, job, signal) {
    const part = `${nameOf(sha256)}.${++count}.part`;
    let timer;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => job.stop(fail('offline', 'The connection stopped')), patience); };
    try {
      await fs.mkdir(dir, { recursive: true });
      alive();
      const response = await fetch(url, { signal }).catch((error) => { throw signal.aborted ? signal.reason : fail('offline', error.message); });
      if (!response.ok) throw fail(response.status === 404 ? 'missing' : 'offline', `The server answered ${response.status}`);
      const hash = createHash('sha256'), file = await fs.open(part, 'w');
      let done = 0;
      try {
        const reader = response.body.getReader();
        for (;;) {
          const { value, done: end } = await reader.read().catch((error) => { throw signal.aborted ? signal.reason : fail('offline', error.message); });
          if (signal.aborted) throw signal.reason;
          if (end) break;
          alive();
          done += value.length;
          if (done > size) { throw fail('damaged', 'The file is larger than announced'); }
          hash.update(value);
          await file.write(value);
          for (const listen of job.listeners) listen(done);
        }
        await file.sync();
      } finally { await file.close(); }
      if (done < size) throw fail('offline', 'The file ended too early');
      if (hash.digest('hex') !== sha256) throw fail('damaged', 'The file is not the one that was published');
      await fs.rename(part, nameOf(sha256));
      return nameOf(sha256);
    } catch (error) {
      job.stop(error); // also closes the connection
      await fs.rm(part, { force: true });
      throw error;
    } finally { clearTimeout(timer); }
  }

  return {
    // Resolves to the path of a complete, checked file. onBytes hears how much of it has arrived.
    async get({ url, size, sha256 }, { onBytes = () => {}, signal } = {}) {
      signal?.throwIfAborted();
      const there = await fs.utimes(nameOf(sha256), new Date(), new Date()).then(() => true, () => false); // also marks it as used
      if (there) { onBytes(size); return nameOf(sha256); }

      let job = running.get(sha256);
      if (!job) {
        const controller = new AbortController();
        job = { listeners: new Set(), users: 0, stop: (reason) => controller.abort(reason) };
        running.set(sha256, job);
        const over = () => { if (running.get(sha256) === job) running.delete(sha256); };
        job.promise = download({ url, size, sha256 }, job, controller.signal).finally(over);
      }
      job.users++;
      job.listeners.add(onBytes);
      const leave = Promise.withResolvers();
      const onAbort = () => leave.reject(signal.reason);
      signal?.addEventListener('abort', onAbort, { once: true });
      try { return await Promise.race([job.promise, leave.promise]); }
      finally {
        signal?.removeEventListener('abort', onAbort);
        job.listeners.delete(onBytes);
        // Whoever leaves last turns off the light.
        if (--job.users === 0 && running.get(sha256) === job) {
          running.delete(sha256);
          job.promise.catch(() => {});
          job.stop(fail('cancelled', 'Cancelled'));
        }
      }
    },

    // The files unused for longest go first. Pieces of a download that was interrupted go too.
    async tidy() {
      const names = await fs.readdir(dir).catch(() => []);
      const files = [];
      for (const name of names) {
        if (running.has(name.split('.')[0])) continue;
        if (name.endsWith('.part')) await fs.rm(nameOf(name), { force: true });
        else files.push({ name, ...(await fs.stat(nameOf(name))) });
      }
      let total = files.reduce((n, f) => n + f.size, 0);
      for (const { name, size } of files.sort((a, b) => a.mtimeMs - b.mtimeMs)) if (total > keep) { await fs.rm(nameOf(name), { force: true }); total -= size; }
    },
  };
}
