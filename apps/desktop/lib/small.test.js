// The small modules around the big ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { characterFromLink, linkIn } from './links.js';
import { createPointer } from './pointer.js';
import { buildRoster, statusOf } from './roster.js';
import { typeOf, whatIsAt } from './served.js';
import { trayMenu } from './tray-menu.js';
import { writeWhole } from './files.js';
import { actionsFor, listNote, matches, rowWords } from '../ui/words.js';
import { fakeClock } from '../../../tests/help/clock.js';
import { manifestOf, packOf, tempDir } from '../../../tests/help/pack.js';

test('a link names a character and nothing more', () => {
  assert.equal(characterFromLink('desk-buddies://character/rowan'), 'rowan');
  assert.equal(characterFromLink('desk-buddies://character/rowan/'), 'rowan');
  for (const bad of ['desk-buddies://character/../x', 'desk-buddies://remove/rowan', 'https://character/rowan', 'desk-buddies://character/rowan?x', null]) assert.equal(characterFromLink(bad), null);
  assert.equal(linkIn(['app', '--flag', 'desk-buddies://character/zhongli']), 'zhongli');
  assert.equal(linkIn([]), null);
});

test('the pointer is followed quickly, a resting one is looked at less often', (t) => {
  const clock = fakeClock(t), point = { x: 0, y: 0 }, heard = [];
  let asked = 0;
  const pointer = createPointer({ screen: { getCursorScreenPoint: () => { asked++; return { ...point }; }, getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 200, height: 100 } }) }, send: (e) => heard.push(e) });
  const during = (ms) => { const before = asked; for (let i = 0; i < ms; i++) clock.step(1); return asked - before; };
  pointer.start(); pointer.start();
  assert.deepEqual(heard, [{ type: 'pointerMove', x: -1, y: -1 }]);
  assert.ok(during(1000) >= 28); during(3000); assert.ok(during(1000) <= 11);
  point.x = 100; point.y = 50; during(100);
  assert.deepEqual(heard.at(-1), { type: 'pointerMove', x: 0, y: 0 });
  assert.equal(heard.length, 2);
  pointer.stop();
  assert.deepEqual([during(500), pointer.running()], [0, false]);
});

test('our pages reach their own files and nothing else', () => {
  const at = (p) => whatIsAt(`buddy://app${p}`, '/srv/app');
  assert.deepEqual(at('/apps/desktop/ui/library.html'), { file: '/srv/app/apps/desktop/ui/library.html' });
  assert.deepEqual(at('/characters/rowan/model.iki?version=1'), { character: 'rowan', name: 'model.iki' });
  for (const bad of ['/characters/rowan/pack.json', '/characters/Bad/model.iki', '/apps/desktop/main.js', '/package.json', '/packages/engine/..%2f..%2fpackage.json', '/apps/desktop/ui%2f..%2fmain.js', '/packages/engine', '/%zz']) assert.equal(at(bad), null, bad);
  assert.equal(whatIsAt('buddy://other/packages/engine/desk.js', '/srv/app'), null);
  assert.equal(typeOf('a.js'), 'text/javascript');
  assert.equal(typeOf('a.bin'), 'application/octet-stream');
});

const listed = (id, changes) => ({ ...packOf(id).entry, ...changes }), mine = (id, version = '1.0.0') => ({ ...manifestOf(id), version, size: 5 });

test('the list joins what is offered with what is here', () => {
  const jobs = { fern: { state: 'downloading', received: 5, total: 10 }, moss: { state: 'failed', message: 'No luck' } };
  const list = buildRoster({
    catalog: [listed('fern'), listed('moss'), listed('oak', { version: '1.1.0', size: 9 }), listed('pine', { runtime: 9 }), listed('reed')],
    categories: { one: 'One' }, installed: [mine('oak'), mine('gone')], job: (id) => jobs[id], active: 'gone',
  });
  assert.deepEqual(list.map((c) => [c.id, c.status]), [['fern', 'downloading'], ['gone', 'active'], ['moss', 'failed'], ['oak', 'installed'], ['pine', 'incompatible'], ['reed', 'available']]);
  const [fern, gone, moss, oak] = list;
  assert.equal(fern.progress, 0.5);
  assert.deepEqual([gone.category, gone.color, gone.update], ['One', '#333333', false]);
  assert.equal(moss.problem, 'No luck');
  assert.deepEqual([oak.update, oak.updateSize, oak.version], [true, 9, '1.0.0']);
  assert.equal(statusOf({ runtime: 1 }), 'available');
});

test('every state has its words and its buttons', () => {
  const base = { size: 1_080_000, updateSize: 2e6, progress: 0.426, problem: '', update: false };
  const words = (status, more) => { const c = { ...base, status, ...more }; return [rowWords(c).text, actionsFor(c).buttons.map((b) => b.label)]; };
  assert.deepEqual(words('available'), ['Available', ['Download · 1.08 MB']]);
  assert.deepEqual(words('downloading'), ['Downloading', ['Cancel']]);
  assert.equal(rowWords({ ...base, status: 'downloading' }).badge, '42%');
  assert.deepEqual(words('failed', { problem: 'x' }), ['Download failed', ['Try again']]);
  assert.deepEqual(words('installed'), ['Installed', ['Show on desktop', 'Remove']]);
  assert.deepEqual(words('installed', { update: true }), ['Update available', ['Show on desktop', 'Update · 2.00 MB', 'Remove']]);
  assert.deepEqual(words('active'), ['Installed', ['Remove']]);
  assert.deepEqual(words('active', { update: true, problem: 'x' }), ['Update available', ['Update · 2.00 MB', 'Remove']]);
  assert.deepEqual(words('incompatible'), ['Needs a newer app', []]);
});

test('searching and what an empty list says', () => {
  const rowan = { name: 'Rowan', role: 'Fox', category: 'Woodland', installed: false };
  assert.ok(matches(rowan, 'all', ' WOOD ')); assert.ok(!matches(rowan, 'installed', '')); assert.ok(!matches(rowan, 'all', 'cat'));
  const note = (state, shown, filter = 'all', query = '') => listNote({ characters: [rowan], online: true, ...state }, shown, filter, query)?.text;
  assert.match(note({ characters: [], online: false }, 0), /can’t be reached/);
  assert.equal(note({ characters: [], online: null }, 0), 'Loading…');
  assert.equal(note({ characters: [] }, 0), 'No characters yet.');
  assert.equal(note({}, 0, 'all', 'x'), 'No characters found.');
  assert.match(note({}, 0, 'installed'), /Nothing installed yet/);
  assert.match(note({ online: false }, 1), /offline/);
  assert.equal(note({}, 1), undefined);
});

test('the tray opens the app first, and every line does its own thing', () => {
  const calls = [], act = new Proxy({}, { get: (_t, name) => (...a) => calls.push([name, ...a]) });
  const state = { installed: [{ id: 'fern', name: 'Fern' }, { id: 'moss', name: 'Moss' }], active: 'moss', visible: true, moving: false, size: 'small', typing: true, startup: { on: true, possible: true } };
  const menu = trayMenu(state, act), line = (label) => menu.find((i) => i.label === label);
  assert.equal(menu[0].label, 'Open Desk Buddies');
  assert.deepEqual(menu.filter((i) => i.type === 'radio').map((i) => [i.label, i.checked]), [['Fern', false], ['Moss', true]]);
  for (const label of ['Open Desk Buddies', 'Fern', 'Move buddy', 'React to typing', 'Hide buddy', 'Run at startup', 'Quit Desk Buddies']) line(label).click();
  line('Size').submenu[2].click();
  assert.deepEqual(calls, [['open'], ['choose', 'fern'], ['toggleMove'], ['toggleTyping'], ['toggleVisible'], ['toggleStartup'], ['quit'], ['resize', 'large']]);
  assert.deepEqual(line('Size').submenu.map((i) => i.checked), [true, false, false]);

  assert.ok(!menu.some((i) => i.label?.startsWith('Get version')));
  const old = trayMenu({ ...state, newer: '2.0.0' }, act);
  assert.deepEqual([old[0].label, old[1].label], ['Open Desk Buddies', 'Get version 2.0.0']);
  old[1].click(); assert.deepEqual(calls.at(-1), ['getApp']);

  const empty = trayMenu({ ...state, installed: [], active: null, visible: false }, act);
  assert.ok(empty.some((i) => i.label === 'None yet'));
  assert.equal(empty.find((i) => i.label === 'Show buddy').enabled, false);
  assert.equal(empty.find((i) => i.label === 'Move buddy').enabled, false);
  assert.equal(trayMenu({ ...state, visible: false }, act).find((i) => i.label === 'Show buddy').enabled, true);
});

test('a file is replaced whole or not at all', async (t) => {
  const dir = await tempDir(t), file = path.join(dir, 'a.json');
  await writeWhole(file, 'one'); await writeWhole(file, 'two');
  assert.equal(await fs.readFile(file, 'utf8'), 'two');
  await fs.mkdir(path.join(dir, 'folder'));
  await assert.rejects(writeWhole(path.join(dir, 'folder'), 'x'));
  assert.deepEqual((await fs.readdir(dir)).sort(), ['a.json', 'folder']);
});
