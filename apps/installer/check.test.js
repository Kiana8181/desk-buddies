import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { binaryKind, checkApp, checkBinary, checkScripts } from './check.js';
import { VERSION, files } from './files.js';
import { tempDir } from '../../tests/help/pack.js';

const elf = (machine) => { const b = Buffer.alloc(64); b.writeUInt32BE(0x7f454c46); b[5] = 1; b.writeUInt16LE(machine, 18); return b; };
const pe = (machine) => { const b = Buffer.alloc(128); b.write('MZ'); b.writeUInt32LE(64, 0x3c); b.writeUInt32BE(0x50450000, 64); b.writeUInt16LE(machine, 68); return b; };
const mach = (cpu) => { const b = Buffer.alloc(32); b.writeUInt32LE(0xfeedfacf); b.writeUInt32LE(cpu, 4); return b; };

test('the first bytes tell which computer a program is for', () => {
  const big = elf(0); big[5] = 2; big.writeUInt16BE(0x3e, 18);
  const kinds = [[elf(0x3e), 'linux-x64'], [elf(0xb7), 'linux-arm64'], [elf(9), 'linux-unknown-9'], [big, 'linux-x64'], [pe(0x8664), 'win32-x64'], [pe(0xaa64), 'win32-arm64'], [pe(1), 'win32-unknown-1'],
    [mach(0x1000007), 'darwin-x64'], [mach(0x100000c), 'darwin-arm64'], [mach(1), 'darwin-unknown-1'], [Buffer.from('hello'), 'not a program'], [Buffer.from('MZ'.padEnd(80)), 'not a program'], [Buffer.alloc(80), 'not a program']];
  for (const [data, kind] of kinds) assert.equal(binaryKind(data), kind);
});

// The least an app needs, for one system.
async function appFor(t, native) {
  const dir = await tempDir(t), write = async (name, data) => { await fs.mkdir(path.dirname(path.join(dir, name)), { recursive: true }); await fs.writeFile(path.join(dir, name), data); };
  await write('package.json', '{"type":"module"}');
  await write('apps/desktop/main.js', "import { app } from 'electron';\nimport fs from 'node:fs';\nimport './lib/a.js';\n// import './lib/not-there.js'\nawait import(x ? './lib/input-mac.js' : './lib/input-native.js');");
  await write('apps/desktop/lib/a.js', "export * from '../data.json';");
  await write('apps/desktop/data.json', '{}');
  await write('apps/desktop/lib/input-native.js', "import 'hook';");
  await write('node_modules/hook/index.js', "require('./lib/inner'); require('path');");
  await write('node_modules/hook/lib/inner.js', '');
  await write('node_modules/hook/hook.node', native);
  for (const name of ['overlay.js', 'library.js', 'overlay-preload.cjs', 'library-preload.cjs']) await write(`apps/desktop/ui/${name}`, '');
  return { dir, write };
}

test('a complete app passes without being started', async (t) => {
  const { dir } = await appFor(t, elf(0x3e));
  assert.deepEqual(checkApp(dir, 'linux-x64'), { scripts: 10, native: path.join('node_modules', 'hook', 'hook.node') });
});

test('a native part for another computer stops the build', async (t) => {
  const { dir } = await appFor(t, elf(0xb7));
  assert.throws(() => checkApp(dir, 'linux-x64'), /is for linux-arm64, not for linux-x64/);
  assert.throws(() => checkBinary(path.join(dir, 'package.json'), 'linux-x64'), /not a program/);
});

test('a missing script, or a second native part, stops the build too', async (t) => {
  const { dir, write } = await appFor(t, elf(0x3e));
  await write('node_modules/other/x.node', elf(0x3e));
  assert.throws(() => checkApp(dir, 'linux-x64'), /One native file expected, found 2/);
  await fs.rm(path.join(dir, 'node_modules/hook/lib/inner.js'));
  assert.throws(() => checkApp(dir, 'linux-x64'), /needs "\.\/lib\/inner", which is not there/);
  await write('apps/desktop/lib/a.js', "import 'nowhere';");
  assert.throws(() => checkScripts(path.join(dir, 'apps/desktop/main.js')), /needs "nowhere"/);
});

test('every installer has the version in its name', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(new Set(Object.values(files)).size, 4);
  for (const name of Object.values(files)) assert.ok(name.includes(VERSION), name);
});
