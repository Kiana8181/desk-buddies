import test from 'node:test';
import assert from 'node:assert/strict';
import { createBuddies } from './buddies.js';
import { cleanSettings } from './settings.js';
import { manifestOf, packOf, tick } from '../../../tests/help/pack.js';

function setup({ saved = {}, here = [], offered = [], damaged = [], obstacle = '', approval = false, startupFails = false, latest = null } = {}) {
  const log = [], shown = [], menus = [], warnings = [];
  let values = cleanSettings(saved), typing = false, following = false, overlay = null, atStartup = false;
  const installed = new Map(here.map((id) => [id, manifestOf(id)]));
  const parts = {
    settings: { get: () => values, set: (c) => { values = { ...values, ...c }; }, saved: async () => log.push('saved') },
    library: {
      scan: async () => {}, has: (id) => installed.has(id), get: (id) => (installed.has(id) ? { manifest: installed.get(id) } : undefined),
      list: () => [...installed.values()], verify: async (id) => { if (!damaged.includes(id)) return true; installed.delete(id); return false; },
      remove: async (id) => { if (id === 'stuck') throw new Error('busy'); installed.delete(id); },
    },
    catalog: { open: async () => {}, refresh: async () => { log.push('refresh'); }, app: () => latest, url: (to) => `https://a.example/${to}`, characters: () => offered.map((id) => packOf(id).entry), categories: () => ({ one: 'One' }), online: () => true, find: (id) => offered.includes(id) ? packOf(id).entry : undefined },
    installer: { job: () => undefined, cancel: (id) => log.push(`cancel ${id}`), install: async (id) => { if (!offered.includes(id)) return false; installed.set(id, manifestOf(id)); return true; } },
    blobs: { tidy: async () => log.push('tidy') },
    startup: { obstacle: () => obstacle, isOn: async () => atStartup, needsApproval: () => approval, set: async (on) => { if (startupFails) throw new Error('refused'); atStartup = on; log.push(`startup ${on}`); } },
    input: { start: async () => { typing = true; }, stop: async () => { typing = false; } },
    pointer: { start: () => { following = true; }, stop: () => { following = false; } },
    overlay: {
      show: async (id) => { overlay = { id, visible: true }; buddies.overlayChanged(); }, close: () => { overlay = null; buddies.overlayChanged(); },
      visible: () => overlay?.visible ?? false, seen: () => overlay?.visible ?? false, moving: () => false, toggleMove: () => log.push('move'), resize: (s) => log.push(`size ${s}`),
      toggleVisible: () => { overlay.visible = !overlay.visible; return buddies.overlayChanged(); },
    },
    version: '1.2.0',
    view: { visit: (to) => log.push(`visit ${to}`), open: () => log.push('open'), show: (s) => shown.push(s), menu: (m) => menus.push(m) },
    warn: (...w) => warnings.push(w.join(' ')),
  };
  const buddies = createBuddies(parts);
  return { buddies, log, shown, menus, warnings, settings: () => values, listening: () => [typing, following], on: () => overlay?.id ?? null, atStartup: () => atStartup };
}

test('the first launch opens the library and turns on "Run at startup" once', async () => {
  const one = setup({ offered: ['fern'] });
  await one.buddies.start();
  assert.deepEqual([one.on(), one.atStartup(), one.settings().startup], [null, true, true]);
  assert.ok(one.log.includes('open')); assert.ok(one.log.includes('tidy'));
  assert.deepEqual([one.buddies.state().selected, one.listening()], ['fern', [false, false]]);
  // Later the system's own switch has the last word.
  const two = setup({ saved: { startup: true } });
  await two.buddies.start();
  assert.equal(two.atStartup(), false);
});

test('startup that is impossible, refused or waiting for a yes', async () => {
  const no = setup({ obstacle: 'Move it first.' }); await no.buddies.start();
  assert.deepEqual([no.settings().startup, no.buddies.state().startup], [null, { on: false, possible: false, hint: 'Move it first.' }]);
  const refused = setup({ startupFails: true }); await refused.buddies.start();
  assert.equal(refused.settings().startup, null); assert.match(refused.warnings[0], /refused/);
  await refused.buddies.act.toggleStartup();
  assert.match(refused.buddies.state().notice, /did not work/);
  const asks = setup({ approval: true }); await asks.buddies.start();
  assert.match(asks.buddies.state().startup.hint, /System Settings/);
  await asks.buddies.act.toggleStartup();
  assert.deepEqual([asks.settings().startup, asks.atStartup()], [false, false]);
});

test('a login start brings the last buddy back without a window', async () => {
  const { buddies, log, on, listening } = setup({ saved: { character: 'fern', startup: true }, here: ['fern', 'moss'] });
  await buddies.start({ atLogin: true });
  assert.deepEqual([on(), listening(), log.includes('open')], ['fern', [true, true], false]);
});

test('a last buddy that is gone or damaged is explained', async () => {
  const gone = setup({ saved: { character: 'fern' }, offered: ['fern'] }); await gone.buddies.start();
  assert.deepEqual([gone.on(), gone.settings().character], [null, null]);
  assert.equal(gone.buddies.state().notice, 'Fern is no longer on this computer. Choose a buddy.');
  const broken = setup({ saved: { character: 'fern' }, here: ['fern'], damaged: ['fern'] }); await broken.buddies.start();
  assert.deepEqual([broken.on(), broken.settings().character], [null, null]);
  assert.match(broken.buddies.state().notice, /damaged/);
});

test('installing and looking leave the desktop alone; choosing changes it', async () => {
  const { buddies, on, settings, shown, menus } = setup({ here: ['fern'], offered: ['moss', 'oak'] });
  await buddies.start(); await buddies.act.choose('fern');
  assert.equal(buddies.state().notice, 'Fern is on your desktop');
  buddies.act.select('moss'); await buddies.act.install('moss');
  assert.deepEqual([on(), buddies.state().selected, buddies.state().active], ['fern', 'moss', 'fern']);
  await buddies.act.choose('moss');
  assert.deepEqual([on(), settings().character, menus.at(-1).active], ['moss', 'moss', 'moss']);
  await buddies.act.install('moss'); // an update shows at once
  assert.equal(on(), 'moss');
  await buddies.act.install('nobody'); await buddies.act.choose('nobody');
  assert.equal(on(), 'moss');
  await tick(60); assert.ok(shown.length >= 1); assert.equal(shown.at(-1).active, 'moss');
  await buddies.act.open('oak'); assert.equal(buddies.state().selected, 'oak');
});

test('the active one turns out damaged: it leaves, and says so', async () => {
  const damaged = [], { buddies, on } = setup({ here: ['fern'], damaged });
  await buddies.start(); await buddies.act.choose('fern');
  damaged.push('fern'); await buddies.act.choose('fern');
  assert.equal(on(), null); assert.match(buddies.state().notice, /damaged/);
});

test('removing: the active one leaves the desktop, others do not touch it', async () => {
  const { buddies, on, listening, settings, warnings } = setup({ here: ['fern', 'moss', 'stuck'] });
  await buddies.start(); await buddies.act.choose('fern');
  await buddies.act.remove('moss'); assert.equal(on(), 'fern');
  await buddies.act.remove('moss');
  await buddies.act.remove('fern');
  assert.deepEqual([on(), listening(), settings().character, buddies.state().notice], [null, [false, false], null, 'Fern removed']);
  await buddies.act.remove('stuck');
  assert.match(warnings.at(-1), /busy/); assert.match(buddies.state().notice, /did not work/);
});

test('it listens only while somebody is there, and only if wanted', async () => {
  const { buddies, listening, settings, menus } = setup({ here: ['fern'] });
  await buddies.start(); await buddies.act.choose('fern');
  await buddies.act.toggleVisible(); assert.deepEqual(listening(), [false, false]);
  assert.equal(menus.at(-1).visible, false);
  await buddies.act.toggleVisible(); assert.deepEqual(listening(), [true, true]);
  await buddies.act.toggleTyping(); assert.deepEqual([listening(), settings().typing], [[false, true], false]);
  await buddies.act.toggleTyping(); assert.deepEqual(listening(), [true, true]);
  buddies.typingFailed(new Error('no hook'));
  assert.equal(menus.at(-1).typing, false); assert.equal(settings().typing, true, 'the wish stays for next time');
});

test('small wishes are passed on, nonsense is not, and stopping saves', async () => {
  const { buddies, log, listening } = setup({ here: ['fern'] });
  await buddies.start(); await buddies.act.choose('fern');
  buddies.act.toggleMove(); buddies.act.resize('large'); buddies.act.resize('constructor'); buddies.act.cancel('fern'); buddies.downloadsChanged();
  assert.deepEqual(log.filter((l) => /move|size|cancel/.test(l)), ['move', 'size large', 'cancel fern']);
  await buddies.stop();
  assert.deepEqual([listening(), log.at(-1)], [[false, false], 'saved']);
});

test('an old app says so and opens the website; a current one stays quiet', async () => {
  const old = setup({ latest: '1.10.0' }); await old.buddies.start({ atLogin: true });
  assert.ok(old.log.includes('refresh'), 'somebody who only uses the tray hears of it too');
  assert.deepEqual([old.buddies.state().newer, old.menus.at(-1).newer], ['1.10.0', '1.10.0']);
  old.buddies.act.getApp();
  assert.equal(old.log.at(-1), 'visit https://a.example/#download');
  for (const latest of [null, '1.2.0', '1.1.9']) {
    const { buddies, log, menus } = setup({ latest }); await buddies.start();
    buddies.act.getApp();
    assert.deepEqual([buddies.state().newer, menus.at(-1).newer, log.some((l) => l.startsWith('visit'))], [null, null, false]);
  }
});
