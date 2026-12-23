// GET /download/<character>/<platform>         the installer, built now if it is not there yet
// GET /download/<character>/<platform>/ready   builds it and answers { name, size }, for the loading state on the site
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { PLATFORMS, readCharacter } from './build.js';
import { createStore } from './store.js';

const { CHARACTERS = '/repo/characters', BASE = '/base', WORK = '/work', PORT = 3000, KEEP_MB = 2000 } = process.env;
const code = createHash('sha256');
for (const f of ['build.js', 'identity.js', 'icons.js', 'package.json', 'windows/installer.nsi']) code.update(await fs.readFile(path.resolve(import.meta.dirname, f)));
code.update(await fs.readFile(`${BASE}/id`));
const version = code.digest('hex'); // a new app or a new recipe never serves an old file

await fs.rm(`${WORK}/tmp`, { recursive: true, force: true }); // left over from a crash
await fs.mkdir(`${WORK}/tmp`, { recursive: true });
const store = await createStore({ dir: `${WORK}/ready`, keep: KEEP_MB * 1e6 });

// Only names that really exist, so a request can never point at another folder.
const known = new Set((await fs.readdir(CHARACTERS, { withFileTypes: true })).filter((d) => d.isDirectory() && /^[a-z][a-z0-9-]*$/.test(d.name)).map((d) => d.name));

async function installer(id, platform) {
  const source = path.join(CHARACTERS, id), who = await readCharacter(source, id), recipe = PLATFORMS[platform];
  const hash = createHash('sha256').update(version).update(platform);
  for (const f of ['manifest.json', 'model.iki', 'picture.webp']) hash.update(await fs.readFile(`${source}/${f}`));
  const file = await store.get(`${id}-${platform}-${hash.digest('hex').slice(0, 16)}`, async (out) => {
    const work = `${WORK}/tmp/${randomUUID()}`, start = Date.now();
    await fs.mkdir(work);
    try { await recipe.build({ who, source, base: BASE, work, out }); console.log(`built ${id} for ${platform} in ${Date.now() - start} ms`); }
    finally { await fs.rm(work, { recursive: true, force: true }); }
  });
  return { file, name: recipe.file(who), type: recipe.type, size: (await fs.stat(file)).size };
}

http.createServer(async (req, res) => {
  const say = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
  try {
    if (req.url === '/health') return say(200, { ok: true });
    const [, id, platform, ready] = req.url.match(/^\/download\/([a-z0-9-]+)\/([a-z-]+)(\/ready)?$/) ?? [];
    if (req.method !== 'GET' || !known.has(id) || !Object.hasOwn(PLATFORMS, platform)) return say(404, { error: 'No such download' });
    const made = await installer(id, platform);
    if (ready) return say(200, { name: made.name, size: made.size });
    const plain = made.name.replace(/[^\x20-\x7e]|["\\]/g, '_');
    res.writeHead(200, {
      'Content-Type': made.type, 'Content-Length': made.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(made.name).replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16))}`,
    });
    await pipeline(createReadStream(made.file), res);
  } catch (error) {
    if (res.headersSent) return res.destroy(); // the visitor cancelled
    if (error.busy) { res.setHeader('Retry-After', '20'); return say(503, { error: 'Busy, try again in a moment' }); }
    console.error(error);
    say(500, { error: 'The installer could not be built' });
  }
}).listen(PORT, () => console.log(`installer service on ${PORT}, characters: ${[...known].join(', ')}`));
