// The list of all characters. The last good copy stays on this computer, so the library also opens offline.
import { LIMITS, parseCatalog } from '../../../packages/catalog/format.js';
import { readJson, writeWhole } from './files.js';

// Packs are checked by fingerprint, and the fingerprints come from here. So this one address has to be safe.
export function checkedAddress(address) {
  const url = new URL(address);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error(`The catalog needs https: ${address}`);
  return url;
}

export function createCatalog({ address, file, fetch, patience = 15_000, warn = console.error }) {
  const url = checkedAddress(address);
  const root = new URL('../../', url); // catalog/v1/catalog.json and packs/ live side by side
  let data = parseCatalog({ schema: 1, characters: [] }), etag = null, online = null, running = null;

  function accept(raw) {
    data = parseCatalog(raw);
    if (data.skipped.length) warn('Left out of the catalog:', data.skipped.join(', '));
  }

  async function ask() {
    try {
      const response = await fetch(url.href, { headers: etag ? { 'If-None-Match': etag } : {}, cache: 'no-cache', signal: AbortSignal.timeout(patience) });
      if (response.status !== 304) {
        if (!response.ok) throw new Error(`The server answered ${response.status}`);
        const text = await response.text();
        if (text.length > LIMITS.catalog) throw new Error('The catalog is too large');
        const raw = JSON.parse(text);
        accept(raw); // throws before anything good is replaced
        etag = response.headers.get('etag');
        await writeWhole(file, JSON.stringify({ etag, raw })).catch((error) => warn('The catalog was not saved:', error.message));
      }
      online = true;
    } catch (error) {
      warn('The catalog could not be refreshed:', error.message);
      online = false;
    }
    return online;
  }

  return {
    async open() {
      try { const saved = await readJson(file); accept(saved.raw); etag = typeof saved.etag === 'string' ? saved.etag : null; }
      catch { etag = null; } // never fetched, or unreadable: the next refresh brings all of it
    },
    // true: up to date. false: the last known list stays.
    refresh: () => (running ??= ask().finally(() => { running = null; })),
    online: () => online,
    characters: () => data.characters,
    categories: () => data.categories,
    app: () => data.app,
    find: (id) => data.characters.find((c) => c.id === id),
    url: (relative) => new URL(relative, root).href,
  };
}
