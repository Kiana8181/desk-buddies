// Our windows load everything from buddy://app/ instead of file://, and this decides what that address may reach:
// the app's own pages and scripts, and the files of characters. Nothing else on the computer.
import path from 'node:path';
import { PACK_FILES, isId } from '../../../packages/catalog/format.js';

const OWN = ['apps/desktop/ui', 'packages/engine', 'packages/catalog', 'packages/design'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.iki': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

export const typeOf = (file) => TYPES[path.extname(file)] ?? 'application/octet-stream';

export function whatIsAt(address, root) {
  const { host, pathname } = new URL(address);
  if (host !== 'app') return null;
  let wanted;
  try { wanted = decodeURIComponent(pathname); } catch { return null; }
  const [, id, name] = wanted.match(/^\/characters\/([^/]+)\/([^/]+)$/) ?? [];
  if (id !== undefined) return isId(id) && PACK_FILES.includes(name) ? { character: id, name } : null;
  const file = path.join(root, wanted);
  return OWN.some((dir) => file.startsWith(path.join(root, dir) + path.sep)) ? { file } : null;
}
