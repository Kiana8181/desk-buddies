// The characters on this computer: one folder each, complete or not there at all.
//   <dir>/rowan/            pack.json and the files it names
//   <dir>/.new-rowan-<n>    being written
//   <dir>/.old-rowan        the previous version, for the moment in which two folders trade places
//   <dir>/.gone-<n>         on its way out
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PACK_FILES, RUNTIME, packSize, parseManifest, parsePack, isId } from '../../../packages/catalog/format.js';
import { readJson } from './files.js';

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');
let count = 0;
const unique = () => `${process.pid}-${Date.now()}-${++count}`;

export function createLibrary({ dir, runtime = RUNTIME, warn = console.error }) {
  const installed = new Map(); // id -> { pack, manifest, size }
  const at = (...names) => path.join(dir, ...names);
  const drop = (name) => fs.rm(at(name), { recursive: true, force: true });

  // thorough: also read every file and compare its fingerprint.
  async function inspect(id, thorough) {
    const pack = parsePack(await readJson(at(id, 'pack.json')), { id });
    if (pack.runtime > runtime) throw new Error('needs a newer version of the app');
    for (const [name, { size, sha256: wanted }] of Object.entries(pack.files)) {
      if (thorough ? sha256(await fs.readFile(at(id, name))) !== wanted : (await fs.stat(at(id, name))).size !== size) throw new Error(`${name} is damaged`);
    }
    const manifest = parseManifest(await readJson(at(id, 'manifest.json')));
    if (manifest.id !== id || manifest.version !== pack.version) throw new Error('the manifest belongs to another pack');
    return { pack, manifest, size: packSize(pack) };
  }

  return {
    has: (id) => installed.has(id),
    get: (id) => installed.get(id),
    list: () => [...installed.values()].map(({ manifest, size }) => ({ ...manifest, size })).sort((a, b) => a.name.localeCompare(b.name)),
    file: (id, name) => (installed.has(id) && PACK_FILES.includes(name) ? at(id, name) : null),

    // Reads the folder and clears away what an interrupted download or update left behind.
    async scan() {
      await fs.mkdir(dir, { recursive: true });
      installed.clear();
      const names = await fs.readdir(dir);
      for (const name of names.filter((n) => n.startsWith('.old-'))) {
        const id = name.slice(5);
        if (isId(id) && !names.includes(id)) { await fs.rename(at(name), at(id)); names.push(id); } else await drop(name);
      }
      for (const name of names.filter((n) => /^\.(new|gone)-/.test(n))) await drop(name);
      for (const id of names.filter(isId)) {
        try { installed.set(id, await inspect(id, false)); }
        catch (error) { warn(`Character "${id}" was skipped:`, error.message); } // one bad folder must not stop the others
      }
    },

    // Before a character goes on the desktop. A damaged one leaves the list, so it can be downloaded again.
    async verify(id) {
      try { installed.set(id, await inspect(id, true)); return true; }
      catch (error) { warn(`Character "${id}" cannot be used:`, error.message); installed.delete(id); return false; }
    },

    // sources: { name: path of a checked file }
    async add(pack, sources) {
      const { id } = pack, fresh = `.new-${id}-${unique()}`, old = `.old-${id}`;
      try {
        await fs.mkdir(at(fresh), { recursive: true });
        for (const name of PACK_FILES) await fs.copyFile(sources[name], at(fresh, name));
        await fs.writeFile(at(fresh, 'pack.json'), JSON.stringify(pack), { flush: true });
        await drop(old);
        await fs.rename(at(id), at(old)).catch((error) => { if (error.code !== 'ENOENT') throw error; });
        await fs.rename(at(fresh), at(id));
        installed.set(id, await inspect(id, true));
        await drop(old);
      } catch (error) { await drop(fresh); throw error; }
    },

    async remove(id) {
      if (!installed.has(id)) return;
      const gone = `.gone-${unique()}`;
      await fs.rename(at(id), at(gone)); // disappears in one step, even if clearing the files fails
      installed.delete(id);
      await drop(gone).catch((error) => warn('Some old files stay until the next start:', error.message));
    },
  };
}
