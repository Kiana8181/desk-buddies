// Is a packed app complete, and made for the right computer? This reads files and starts nothing, because the
// native parts belong to another system, and the input hook even needs a screen to be connected to.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// What kind of program file is this? From the first bytes: ELF (Linux), PE (Windows) or Mach-O (macOS).
export function binaryKind(data) {
  if (data.length >= 20 && data.readUInt32BE(0) === 0x7f454c46) {
    const machine = data[5] === 2 ? data.readUInt16BE(18) : data.readUInt16LE(18);
    return `linux-${{ 0x3e: 'x64', 0xb7: 'arm64' }[machine] ?? `unknown-${machine}`}`;
  }
  if (data.length >= 64 && data.toString('latin1', 0, 2) === 'MZ') {
    const at = data.readUInt32LE(0x3c);
    if (at + 6 <= data.length && data.readUInt32BE(at) === 0x50450000) {
      const machine = data.readUInt16LE(at + 4);
      return `win32-${{ 0x8664: 'x64', 0xaa64: 'arm64', 0x14c: 'ia32' }[machine] ?? `unknown-${machine}`}`;
    }
  }
  if (data.length >= 8 && data.readUInt32LE(0) === 0xfeedfacf) {
    const machine = data.readUInt32LE(4);
    return `darwin-${{ 0x1000007: 'x64', 0x100000c: 'arm64' }[machine] ?? `unknown-${machine}`}`;
  }
  return 'not a program';
}

export function checkBinary(file, wanted) {
  const kind = binaryKind(fs.readFileSync(file));
  if (kind !== wanted) throw new Error(`${file} is for ${kind}, not for ${wanted}`);
}

const LOADS = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
const BUILT_IN = /^(node:|electron$)/;

// Follows every import and require with a fixed name, starting at one file. A part that somebody trimmed away by
// mistake stops the build here and not on a visitor's computer.
export function checkScripts(entry, { optional = () => false } = {}) {
  const seen = new Set(), queue = [fs.realpathSync(entry)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.[cm]?js$/.test(file)) continue;
    const code = fs.readFileSync(file, 'utf8').replace(/^\s*(\/\/|\*).*$/gm, ''), require = createRequire(file);
    for (const [, , name] of code.matchAll(LOADS)) {
      if (BUILT_IN.test(name) || require.resolve.paths(name) === null || optional(name)) continue;
      try { queue.push(fs.realpathSync(name.startsWith('.') ? localFile(path.resolve(path.dirname(file), name)) : require.resolve(name))); }
      catch { throw new Error(`${file} needs "${name}", which is not there`); }
    }
  }
  return seen;
}
const localFile = (at) => ['', '.js', '.cjs', '.json', '.node', '/index.js'].map((end) => at + end).find((f) => fs.statSync(f, { throwIfNoEntry: false })?.isFile()) ?? at;

// One packed app: every script it can reach, and every native file in it.
export function checkApp(dir, target) {
  const scripts = new Set();
  // The two input files are loaded by a name chosen at run time, so follow the one this system uses.
  const input = target.startsWith('darwin') ? 'input-mac.js' : 'input-native.js';
  for (const entry of ['apps/desktop/main.js', `apps/desktop/lib/${input}`, 'apps/desktop/ui/overlay.js', 'apps/desktop/ui/library.js', 'apps/desktop/ui/overlay-preload.cjs', 'apps/desktop/ui/library-preload.cjs'])
    for (const file of checkScripts(path.join(dir, entry), { optional: (name) => name.startsWith('@koromix/') || /input-(mac|native)\.js$/.test(name) })) scripts.add(file);
  const natives = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.node'));
  if (natives.length !== 1) throw new Error(`One native file expected, found ${natives.length}: ${natives.join(', ')}`);
  checkBinary(path.join(dir, natives[0]), target);
  return { scripts: scripts.size, native: natives[0] };
}
