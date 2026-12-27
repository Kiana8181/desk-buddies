// Measures a packaged macOS app: node tools/bench/measure.mjs <App.app> <label> [seconds] [profile folder] [--library]
// CPU: processor time of the whole process tree. Memory: physical footprint, the number Activity Monitor shows.
// GPU: the time the driver booked for each process. Energy: the "power" column of top, which has no unit.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [bundle, label, seconds = '60', profile] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const withLibrary = process.argv.includes('--library');
const DURATION = Number(seconds);
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64e6, stdio: ['ignore', 'pipe', 'ignore'] });

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'buddy-bench-'));
const copy = path.join(work, 'Bench.app');
run('ditto', bundle, copy);
const appDir = path.join(copy, 'Contents/Resources/app');
const pkgFile = path.join(appDir, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
const realMain = path.join(appDir, pkg.main);
fs.copyFileSync(new URL('entry.mjs', import.meta.url), path.join(appDir, 'bench-entry.mjs'));
fs.writeFileSync(pkgFile, JSON.stringify({ ...pkg, main: 'bench-entry.mjs' }));
run('codesign', '--force', '--sign', '-', copy); // the copy changed, so its seal has to be made again
const executable = path.join(copy, 'Contents/MacOS', fs.readdirSync(path.join(copy, 'Contents/MacOS'))[0]);

function start(userData) {
  const events = [], spawnedAt = Date.now();
  const child = spawn(executable, [], { env: { ...process.env, BENCH_USER_DATA: userData, BENCH_MAIN: realMain }, stdio: ['pipe', 'pipe', 'ignore'] });
  let rest = '';
  child.stdout.on('data', (chunk) => {
    const lines = (rest + chunk).split('\n'); rest = lines.pop();
    for (const line of lines) if (line.startsWith('BENCH ')) events.push(JSON.parse(line.slice(6)));
  });
  const until = async (test, limit = 30) => {
    for (let i = 0; i < limit * 100; i++) { const hit = events.find(test); if (hit) return hit; await wait(0.01); }
    throw new Error(`Nothing happened in ${limit} s: ${JSON.stringify(events)}`);
  };
  return { child, events, until, spawnedAt, tell: (command) => child.stdin.write(`${command}\n`) };
}
async function stop(app) {
  const gone = new Promise((r) => app.child.once('exit', r));
  app.tell('quit');
  await Promise.race([gone, wait(5)]);
  if (app.child.exitCode === null) app.child.kill('SIGKILL');
}

function tree(root) {
  const rows = run('ps', '-axo', 'pid=,ppid=,time=').trim().split('\n').map((l) => l.trim().split(/\s+/));
  const seconds = (t) => t.split(/[:-]/).reduce((n, part) => n * 60 + Number(part), 0);
  const found = new Map(), queue = [String(root)];
  while (queue.length) {
    const pid = queue.pop();
    for (const [p, parent, time] of rows) { if (p === pid) found.set(p, seconds(time)); if (parent === pid) queue.push(p); }
  }
  return found;
}
function gpuTime(pids) {
  const text = run('ioreg', '-r', '-w', '0', '-d', '1', '-c', 'AGXDeviceUserClient');
  let total = 0;
  for (const block of text.split(/^\+-o /m)) {
    const pid = block.match(/"IOUserClientCreator" = "pid (\d+),/)?.[1];
    if (pids.has(pid)) for (const [, ns] of block.matchAll(/"accumulatedGPUTime"=(\d+)/g)) total += Number(ns);
  }
  return total / 1e9;
}
const footprint = (pids) => [...pids.keys()].reduce((sum, pid) => {
  const [, n, unit] = run('footprint', '-p', pid).match(/Footprint:\s+([\d.]+)\s+(\w+)/) ?? [0, 0, 'MB'];
  return sum + Number(n) * ({ KB: 1 / 1024, MB: 1, GB: 1024 })[unit];
}, 0);
const secondsSinceInput = () => Number(run('ioreg', '-r', '-d', '1', '-c', 'IOHIDSystem').match(/"HIDIdleTime" = (\d+)/)?.[1] ?? 0) / 1e9;

async function sample(app, name) {
  const before = tree(app.child.pid), gpuBefore = gpuTime(before), from = Date.now();
  const top = spawn('top', ['-l', '2', '-s', String(DURATION), '-stats', 'pid,power,idlew', ...[...before.keys()].flatMap((p) => ['-pid', p])], { stdio: ['ignore', 'pipe', 'ignore'] });
  let text = ''; top.stdout.on('data', (d) => { text += d; });
  await wait(DURATION);
  const after = tree(app.child.pid), took = (Date.now() - from) / 1000, gpuAfter = gpuTime(after);
  await Promise.race([new Promise((r) => top.once('close', r)), wait(8)]);
  const last = text.split(/^PID .*$/m).at(-1).trim().split('\n').map((l) => l.trim().split(/\s+/)).filter(([p]) => after.has(p));
  let cpu = 0; for (const [pid, time] of after) cpu += time - (before.get(pid) ?? 0);
  const round = (n, d = 2) => Number(n.toFixed(d));
  return {
    scenario: name, seconds: round(took, 1), processes: after.size,
    cpuPercentOfOneCore: round(cpu / took * 100), gpuPercent: round((gpuAfter - gpuBefore) / took * 100),
    memoryMB: round(footprint(after), 1), topPower: round(last.reduce((n, r) => n + Number(r[1]), 0)),
    personTouchedInput: secondsSinceInput() < took,
  };
}

const newProfile = () => { const d = fs.mkdtempSync(path.join(work, 'profile-')); if (profile) fs.cpSync(profile, d, { recursive: true }); return d; };
const report = { label, date: new Date().toISOString(), machine: os.cpus()[0].model, memoryGB: os.totalmem() / 2 ** 30, macOS: run('sw_vers', '-productVersion').trim(), power: run('pmset', '-g', 'batt').split('\n')[0], startup: [], scenarios: [] };
try {
  const same = newProfile();
  for (let i = 0; i < 6; i++) {
    const app = start(same);
    const shown = await app.until((e) => e.event === 'shown' && e.overlay), live = await app.until((e) => e.event === 'live' && e.overlay);
    report.startup.push({ run: i ? 'warm' : 'first', shownMs: shown.at - app.spawnedAt, liveMs: live.at - app.spawnedAt });
    await wait(1); await stop(app); await wait(1);
  }
  const app = start(same);
  await app.until((e) => e.event === 'live' && e.overlay);
  app.tell('closeLibrary'); await wait(5);
  app.tell('active'); await wait(3); report.scenarios.push(await sample(app, 'typing and moving'));
  app.tell('rest'); await wait(15); report.scenarios.push(await sample(app, 'visible, asleep'));
  app.tell('hide'); await wait(5); report.scenarios.push(await sample(app, 'hidden'));
  app.tell('show'); await wait(2);
  if (withLibrary) {
    app.tell('openLibrary'); await wait(12); report.scenarios.push(await sample(app, 'library open'));
    app.tell('closeLibrary'); await wait(12); report.scenarios.push(await sample(app, 'library closed again, asleep'));
  }
  await stop(app);
} finally { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 }); }
console.log(JSON.stringify(report, null, 2));
