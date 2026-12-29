import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { UUID, createExtension } from './extension.js';
import { tempDir } from '../../../tests/help/pack.js';

// A small GNOME. known: has it noticed the extension, which it does only at login?
async function setup(t, { version = '50.1', known = true, list = "['dock@ubuntu.com']", answer = 0, refuse = false } = {}) {
  const folder = await tempDir(t), socket = path.join(folder, 'socket'), ran = [], asked = [];
  await fs.writeFile(path.join(folder, 'metadata.json'), '{"shell-version":["50"]}');
  async function run(program, args) {
    ran.push([program, ...args].join(' '));
    if (program === 'gnome-shell') return { stdout: `GNOME Shell ${version}\n` };
    if (args[0] === 'get') return { stdout: list };
    if (program === 'gnome-extensions') { if (!known) throw new Error('does not exist'); await fs.writeFile(socket, ''); }
    if (args[0] === 'set') { if (refuse) throw new Error('read-only'); list = args.at(-1); }
    return { stdout: '' };
  }
  const extension = createExtension({ socket, folder, run, waitMs: 1, warn() {}, ask: async (what) => { asked.push(what.message); return answer; } });
  await extension.look();
  ran.length = 0;
  return { extension, ran, asked, socket, list: () => list };
}

test('a yes runs the command, and the offer is gone', async (t) => {
  const { extension, ran, asked } = await setup(t);
  assert.ok(extension.offered()); assert.match(extension.hint(), /cannot notice/);
  await Promise.all([extension.turnOn(), extension.turnOn()]);
  assert.deepEqual(ran, [`gnome-extensions enable ${UUID}`]);
  assert.deepEqual([asked.length, extension.offered(), extension.hint()], [1, false, ''], 'asked once');
  await extension.turnOn();
  assert.equal(asked.length, 1);
});

test('a no changes nothing, and the offer stays', async (t) => {
  const { extension, ran } = await setup(t, { answer: 1 });
  await extension.turnOn();
  assert.deepEqual([ran, extension.offered()], [[], true]);
});

test('right after installing it is noted for the next login, next to the other extensions', async (t) => {
  for (const [before, after] of [["['dock@ubuntu.com']", `['dock@ubuntu.com', '${UUID}']`], ['@as []', `['${UUID}']`]]) {
    const { extension, asked, list } = await setup(t, { known: false, list: before });
    await extension.turnOn();
    assert.equal(list(), after);
    assert.match(asked[1], /log out and back in/);
    assert.equal(extension.offered(), false); assert.match(extension.hint(), /Log out/);
  }
});

test('somebody who said yes before is not asked again', async (t) => {
  const { extension } = await setup(t, { list: `['${UUID}']` });
  assert.equal(extension.offered(), false);
});

test('a failure is explained', async (t) => {
  const { extension, asked } = await setup(t, { known: false, refuse: true });
  await extension.turnOn();
  assert.match(asked[1], /could not be turned on/);
  assert.ok(extension.offered());
});

test('no offer on other systems, another GNOME or without the package', async (t) => {
  const elsewhere = createExtension({ socket: null, run: () => assert.fail('nothing may run'), ask: () => assert.fail('nobody is asked') });
  await elsewhere.look(); await elsewhere.turnOn();
  assert.deepEqual([elsewhere.offered(), elsewhere.hint()], [false, '']);
  assert.equal((await setup(t, { version: '46.2' })).extension.offered(), false);
  const bare = createExtension({ socket: '/nowhere/socket', folder: '/nowhere', ask() {} });
  await bare.look();
  assert.equal(bare.offered(), false); assert.match(bare.hint(), /cannot notice/);
});
