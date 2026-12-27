// Puts build/cdn where people download from: a folder, or a bucket of any S3-compatible storage.
//   node tools/packs/publish.js /srv/desk-buddies
//   node tools/packs/publish.js s3://bucket/optional/prefix        (AWS CLI, AWS_ENDPOINT_URL for other providers)
// Only what is missing is sent. The catalog goes last, after every file it promises has been seen in its place.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { CATALOG_PATH, PACK_FILES, packPath, parseCatalog, parsePack } from '../../packages/catalog/format.js';
import { buildDir, fingerprint } from './source.js';

const FOREVER = 'public, max-age=31536000, immutable', ALWAYS_ASK = 'public, no-cache';
const TYPES = { '.json': 'application/json', '.iki': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };

export function folderStore(dir) {
  const at = (key) => path.join(dir, key);
  return {
    read: (key) => fs.readFile(at(key)).catch((error) => { if (error.code === 'ENOENT') return null; throw error; }),
    size: (key) => fs.stat(at(key)).then((s) => s.size, () => null),
    async write(key, data) {
      await fs.mkdir(path.dirname(at(key)), { recursive: true });
      await fs.writeFile(`${at(key)}.tmp`, data, { flush: true });
      await fs.rename(`${at(key)}.tmp`, at(key));
    },
  };
}

export function bucketStore(address, run = promisify(execFile)) {
  const { hostname: bucket, pathname } = new URL(address), prefix = pathname.replace(/^\/|\/$/g, ''), keyOf = (key) => (prefix ? `${prefix}/${key}` : key);
  const aws = (command, key, ...more) => run('aws', ['s3api', command, '--bucket', bucket, '--key', keyOf(key), ...more], { maxBuffer: 1e6 });
  const absent = (error) => { if (/\b404\b|NoSuchKey|Not Found/.test(`${error.stderr ?? ''}${error.message}`)) return null; throw error; };
  const through = async (work) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'publish-')), file = path.join(dir, 'file');
    try { return await work(file); } finally { await fs.rm(dir, { recursive: true }); }
  };
  return {
    read: (key) => through((file) => aws('get-object', key, file).then(() => fs.readFile(file), absent)),
    size: (key) => aws('head-object', key).then(({ stdout }) => JSON.parse(stdout).ContentLength, absent),
    write: (key, data, { type, cache }) => through(async (file) => { await fs.writeFile(file, data); await aws('put-object', key, '--body', file, '--content-type', type, '--cache-control', cache); }),
  };
}

export async function publish({ from = path.join(buildDir(), 'cdn'), store, log = console.log }) {
  const read = (key) => fs.readFile(path.join(from, key));
  const send = async (key, cache = FOREVER) => store.write(key, await read(key), { type: TYPES[path.extname(key)], cache });
  const catalog = parseCatalog(JSON.parse(await read(CATALOG_PATH)));
  let sent = 0;

  for (const { id, version } of catalog.characters) {
    const key = packPath(id, version, 'pack.json'), mine = await read(key), theirs = await store.read(key);
    if (theirs) {
      if (!theirs.equals(mine)) throw new Error(`${id} ${version} is published already and was different. Raise "version" in its manifest.`);
      continue;
    }
    for (const name of PACK_FILES) await send(packPath(id, version, name));
    await send(key); // last, so it marks a complete pack
    sent++;
    log(`new: ${id} ${version}`);
  }
  for (const entry of await fs.readdir(path.join(from, 'art'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const key = path.relative(from, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
    if (await store.size(key) === null) await send(key);
  }

  // Look before promising: every file of every pack, as the storage has it now.
  for (const { id, version, pack } of catalog.characters) {
    const text = await store.read(packPath(id, version, 'pack.json'));
    if (!text || fingerprint(text).sha256 !== pack.sha256) throw new Error(`${id} ${version}: pack.json did not arrive`);
    for (const [name, { size }] of Object.entries(parsePack(JSON.parse(text), { id, version }).files)) {
      if (await store.size(packPath(id, version, name)) !== size) throw new Error(`${id} ${version}: ${name} did not arrive`);
    }
  }
  await send(CATALOG_PATH, ALWAYS_ASK);
  log(`${catalog.characters.length} characters in the catalog, ${sent} new`);
  return { sent };
}

if (import.meta.main) {
  const target = process.argv[2];
  if (!target) { console.error('Where to? A folder or s3://bucket/prefix'); process.exit(2); }
  await publish({ store: target.startsWith('s3://') ? bucketStore(target) : folderStore(path.resolve(target)) });
}
