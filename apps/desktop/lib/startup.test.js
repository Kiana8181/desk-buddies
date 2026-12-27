import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createStartup } from './startup.js';
import { tempDir } from '../../../tests/help/pack.js';

const fakeApp = (answer = {}) => { const calls = []; return { calls, answer, getLoginItemSettings: (o) => { calls.push(['get', o]); return answer; }, setLoginItemSettings: (o) => { calls.push(['set', o]); } }; };

test('Linux: a file in the autostart folder, and the desktop’s own switch is respected', async (t) => {
  const home = await tempDir(t), startup = createStartup({ platform: 'linux', packaged: true, exe: '/usr/bin/desk-buddies', home, args: ['x', '--at-login'] });
  const file = path.join(home, '.config/autostart/desk-buddies.desktop');
  assert.equal(startup.obstacle(), '');
  assert.equal(await startup.isOn(), false);
  await startup.set(true);
  assert.match(await fs.readFile(file, 'utf8'), /^Exec=\/usr\/bin\/desk-buddies --at-login\nTryExec=\/usr\/bin\/desk-buddies$/m);
  assert.equal(await startup.isOn(), true);
  await fs.appendFile(file, 'Hidden=true\n');
  assert.equal(await startup.isOn(), false);
  await startup.set(false); await startup.set(false);
  await assert.rejects(fs.stat(file));
  assert.equal(startup.atLogin(), true);
  assert.equal(startup.needsApproval(), false);
  await createStartup({ platform: 'linux', packaged: true, exe: 'x', home, env: { XDG_CONFIG_HOME: path.join(home, 'other') } }).set(true);
  await fs.stat(path.join(home, 'other/autostart/desk-buddies.desktop'));
});

test('Windows: the same path and flag for writing and for asking', async () => {
  const app = fakeApp({ openAtLogin: true, executableWillLaunchAtLogin: false }), startup = createStartup({ app, platform: 'win32', packaged: true, exe: 'C:\\b.exe', home: 'C:\\' });
  assert.equal(await startup.isOn(), false, 'switched off in the Task Manager');
  app.answer.executableWillLaunchAtLogin = true;
  assert.equal(await startup.isOn(), true);
  await startup.set(false);
  assert.deepEqual(app.calls.at(-1), ['set', { openAtLogin: false, enabled: false, path: 'C:\\b.exe', args: ['--at-login'] }]);
  assert.equal(startup.atLogin(), false);
});

test('macOS: only from Applications, and the person may still have to agree', async () => {
  const app = fakeApp({ status: 'requires-approval', wasOpenedAtLogin: true }), make = (exe, packaged = true) => createStartup({ app, platform: 'darwin', packaged, exe, home: '/Users/a' });
  assert.match(make('/private/var/folders/x/AppTranslocation/a').obstacle(), /Move Desk Buddies/);
  assert.match(make('/Applications/a', false).obstacle(), /Only the installed app/);
  for (const good of ['/Applications/D.app/x', '/Users/a/Applications/D.app/x']) assert.equal(make(good).obstacle(), '');
  const startup = make('/Applications/a');
  assert.deepEqual([await startup.isOn(), startup.needsApproval(), startup.atLogin()], [false, true, true]);
  app.answer.status = 'enabled';
  assert.deepEqual([await startup.isOn(), startup.needsApproval()], [true, false]);
  await startup.set(true);
  assert.deepEqual(app.calls.at(-1), ['set', { openAtLogin: true }]);
});
