// Who a character is on a computer. Every character is an app of its own, so two of them can run side by side.
import fs from 'node:fs';

export const VERSION = JSON.parse(fs.readFileSync(new URL('package.json', import.meta.url), 'utf8')).version;

export function identity(id, manifest) {
  const app = `desk-buddy-${id}`;
  // A display name ends up in file names and scripts on three systems, so keep plain letters only.
  const name = String(manifest.name).normalize('NFKC').replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 40) || app;
  return { id, app, name, tagline: String(manifest.tagline ?? '').replace(/\s+/g, ' ').trim(), scene: manifest.scene };
}

// The app takes its name, and with it the place of its settings, from here.
export const packageJson = ({ app }) => JSON.stringify({ name: app, version: VERSION, type: 'module', main: 'apps/desktop/main.js' });
