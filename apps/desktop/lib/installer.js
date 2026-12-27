// Brings characters from the catalog to this computer, one job per character.
import { RUNTIME, PACK_FILES, packPath, packSize, parseManifest, parsePack } from '../../../packages/catalog/format.js';
import { readJson } from './files.js';

const damaged = (message) => Object.assign(new Error(message), { code: 'damaged' });

// What the person reads. The technical reason goes to the log.
export function explain(error) {
  if (error.code === 'ENOSPC') return 'Your disk is full. Free some space and try again.';
  if (error.code === 'damaged') return 'The download arrived damaged. Try again.';
  if (error.code === 'missing') return 'This character isn’t available right now. Try again later.';
  if (error.code === 'offline') return 'The connection was lost. Check your internet and try again.';
  return 'The character could not be saved. Try again.';
}

export function createInstaller({ catalog, blobs, library, runtime = RUNTIME, onChange = () => {}, warn = console.error }) {
  const jobs = new Map(); // id -> { state: 'downloading' | 'failed', received, total, message }

  const source = ({ id, version }, name, { size, sha256 }) => ({ url: catalog.url(packPath(id, version, name)), size, sha256 });

  async function describe(entry, options) {
    if (entry.runtime > runtime) throw damaged('This character needs a newer version of the app');
    const pack = parsePack(await readJson(await blobs.get(source(entry, 'pack.json', entry.pack), options)), entry);
    if (pack.runtime !== entry.runtime || packSize(pack) !== entry.size) throw damaged('The pack does not match the catalog');
    return pack;
  }

  async function run(entry, job) {
    const { signal } = job.controller;
    const pack = await describe(entry, { signal });
    const arrived = {};
    const sources = Object.fromEntries(await Promise.all(PACK_FILES.map(async (name) => [name, await blobs.get(source(entry, name, pack.files[name]), {
      signal,
      onBytes(bytes) {
        arrived[name] = bytes;
        job.received = Object.values(arrived).reduce((a, b) => a + b, 0);
        onChange();
      },
    })])));
    const manifest = parseManifest(await readJson(sources['manifest.json']));
    if (manifest.id !== entry.id || manifest.version !== entry.version) throw damaged('The manifest belongs to another pack');
    signal.throwIfAborted(); // from here on it is quicker to finish than to stop
    await library.add(pack, sources);
  }

  return {
    job(id) {
      const job = jobs.get(id);
      return job && { state: job.state, received: job.received, total: job.total, message: job.message };
    },

    // Resolves to true when the character is installed. Asking twice while it runs starts nothing new.
    async install(id) {
      const entry = catalog.find(id);
      if (!entry) return false;
      const current = jobs.get(id);
      if (current?.state === 'downloading') return current.promise;
      const job = { state: 'downloading', received: 0, total: entry.size, message: '', controller: new AbortController() };
      jobs.set(id, job);
      onChange();
      job.promise = run(entry, job).then(() => { jobs.delete(id); return true; }, (error) => {
        // One file failing ends the others. Finished ones stay, so the next try continues from there.
        const cancelled = job.controller.signal.aborted;
        job.controller.abort(error);
        if (cancelled) jobs.delete(id);
        else { warn(`"${id}" was not installed:`, error.message); Object.assign(job, { state: 'failed', message: explain(error) }); }
        return false;
      }).finally(onChange);
      return job.promise;
    },

    cancel(id) {
      const job = jobs.get(id);
      if (job?.state === 'downloading') job.controller.abort(Object.assign(new Error('Cancelled'), { code: 'cancelled' }));
    },

    // A file of a character that is only being looked at. It waits in the cache in case it gets installed.
    async preview(id, name) {
      const entry = catalog.find(id);
      if (!entry) return null;
      if (name === 'thumb.webp') return blobs.get(source(entry, name, entry.thumb));
      const pack = await describe(entry);
      const file = await blobs.get(source(entry, name, pack.files[name]));
      if (name === 'manifest.json') parseManifest(await readJson(file)); // it becomes part of a page, so check it first
      return file;
    },
  };
}
