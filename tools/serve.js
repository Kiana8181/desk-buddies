// A small static server for tests and for trying a finished build: node tools/serve.js <folder> [port]
// Behaves like the container where it matters: slash redirects, the 404 page and "has it changed?" questions.
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.iki': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

export async function serve(dir, port = 0, { before = () => false } = {}) {
  const root = path.resolve(dir);
  const server = http.createServer(async (request, response) => {
    if (await before(request, response)) return;
    const { pathname } = new URL(request.url, 'http://localhost'), wanted = path.join(root, decodeURIComponent(pathname));
    if (wanted !== root && !wanted.startsWith(root + path.sep)) return response.writeHead(400).end();
    const folder = (await fs.stat(wanted).catch(() => null))?.isDirectory();
    if (folder && !pathname.endsWith('/')) return response.writeHead(301, { Location: `${pathname}/` }).end();
    const file = folder ? path.join(wanted, 'index.html') : wanted;
    const data = await fs.readFile(file).catch(() => null);
    if (!data) return response.writeHead(404, { 'Content-Type': TYPES['.html'] }).end(await fs.readFile(path.join(root, '404.html')).catch(() => 'Not found'));
    const etag = `"${createHash('sha256').update(data).digest('hex').slice(0, 20)}"`;
    if (request.headers['if-none-match'] === etag) return response.writeHead(304, { ETag: etag }).end();
    response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Content-Length': data.length, ETag: etag }).end(data);
  });
  await new Promise((done) => { server.listen(port, '127.0.0.1', done); });
  return { address: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }) };
}

if (import.meta.main) console.log((await serve(process.argv[2], Number(process.argv[3] ?? 0))).address);
