// The top folder of the repository. Astro bundles our build scripts into another folder, so instead of
// counting "../" this climbs until it finds the workspace file.
import fs from 'node:fs';
import path from 'node:path';

export function rootFrom(dir) {
  if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
  const above = path.dirname(dir);
  if (above === dir) throw new Error('pnpm-workspace.yaml was not found');
  return rootFrom(above);
}
export const ROOT = rootFrom(import.meta.dirname);
