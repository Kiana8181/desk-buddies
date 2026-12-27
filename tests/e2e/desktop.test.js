// Drives the real app. From the source: node --test tests/e2e/desktop.test.js
// A packaged one: DESK_BUDDIES_APP=<path of its program> node --test tests/e2e/desktop.test.js
// A computer without a graphics chip: TEST_FLAGS=--enable-unsafe-swiftshader. As root in a container also --no-sandbox.
// It needs a desktop session and finished packs (npm run packs). Every test has its own server and profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright';
import { ROOT } from '../../tools/root.js';
import { serve } from '../../tools/serve.js';

const PACKAGED = process.env.DESK_BUDDIES_APP;
const CDN = process.env.CDN_DIR || path.join(ROOT, 'build/cdn');
const FLAGS = [...(process.platform === 'linux' ? ['--ozone-platform=x11'] : []), ...(process.env.TEST_FLAGS?.split(' ').filter(Boolean) ?? [])];
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(test, what, limit = 15_000) {
  const end = Date.now() + limit;
  for (;;) {
    const hit = await test();
    if (hit) return hit;
    if (Date.now() > end) throw new Error(`Never happened: ${what}`);
    await pause(50);
  }
}

async function setup(t, { before } = {}) {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'desk-buddies-e2e-'));
  // "Run at startup" is decided here, so a test never changes the computer it runs on.
  await fs.writeFile(path.join(profile, 'settings.json'), JSON.stringify({ startup: false }));
  const server = await serve(CDN, 0, { before });
  const env = { ...process.env, DESK_BUDDIES_CATALOG: `${server.address}/catalog/v1/catalog.json` };
  delete env.ELECTRON_RUN_AS_NODE; // set when the packaged program itself runs these tests
  const command = { executablePath: PACKAGED, args: [...(PACKAGED ? [] : [ROOT]), ...FLAGS, `--user-data-dir=${profile}`], env };
  const running = new Set();
  let online = true;
  const goOffline = async () => { if (online) { online = false; await server.close(); } };
  t.after(async () => {
    for (const app of running) await app.close().catch(() => {});
    await goOffline();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  async function launch(...args) {
    const app = await _electron.launch({ ...command, args: [...command.args, ...args] });
    running.add(app);
    const said = []; // what the pages wrote to their consoles
    app.context().on('console', (m) => said.push(`${m.page()?.url().includes('overlay.html') ? 'buddy' : 'library'}: ${m.text()}`));
    app.context().setDefaultTimeout(10_000);
    app.on('close', () => running.delete(app));
    // Keep the newest tray menu where a test can click it.
    await app.evaluate(({ Menu }) => {
      const real = Menu.buildFromTemplate;
      Menu.buildFromTemplate = (items) => { if (items[0]?.label === 'Open Desk Buddies') globalThis.trayItems = items; return real(items); };
    });
    const find = (part) => app.windows().find((w) => w.url().includes(part));
    return {
      app, said,
      library: () => until(() => find('library.html'), 'the library window'),
      overlay: () => until(() => find('overlay.html'), 'the buddy window'),
      windows: () => app.windows().map((w) => new URL(w.url()).pathname.split('/').at(-1)),
      bounds: () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())?.getBounds()),
      visible: () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isAlwaysOnTop())?.isVisible() ?? false),
      menu: () => app.evaluate(() => globalThis.trayItems?.map(({ label, type, checked, enabled, submenu }) => ({ label, type, checked, enabled, submenu: submenu?.map((s) => s.label) }))),
      pick: (label, sub) => until(() => app.evaluate((_electron, [name, inner]) => {
        const item = globalThis.trayItems?.find((i) => i.label === name);
        (inner ? item?.submenu.find((i) => i.label === inner) : item)?.click();
        return Boolean(item);
      }, [label, sub]), `"${label}" in the tray menu`),
      quit: async () => {
        const process = app.process(), gone = new Promise((done) => { process.once('exit', done); });
        await app.evaluate(({ app: electron }) => { setTimeout(() => electron.quit(), 0); }).catch(() => {});
        await gone;
        running.delete(app);
      },
    };
  }
  return { profile, launch, goOffline, command, settings: async () => JSON.parse(await fs.readFile(path.join(profile, 'settings.json'), 'utf8')) };
}
const row = (id) => `.app-row[data-character=${id}]`;
async function install(page, id) {
  await page.click(row(id));
  await page.click(`[data-do=install][data-id=${id}]`);
  await page.waitForSelector(`[data-do=choose][data-id=${id}]`);
}
async function choose(page, id) {
  await page.click(row(id));
  await page.click(`[data-do=choose][data-id=${id}]`);
  await page.waitForSelector(`${row(id)} .status-dot`);
}

test('install, show, switch, quit, and come back offline', async (t) => {
  const { launch, goOffline, settings } = await setup(t);
  const one = await launch(), page = await one.library();
  await page.waitForSelector('.app-row');
  await page.click(row('rowan'));
  assert.match(await page.textContent('[data-do=install][data-id=rowan]'), /^\s*Download · 1\.\d\d MB$/);
  await install(page, 'rowan');
  assert.equal(await page.locator('[data-do=remove]').count(), 1);
  assert.deepEqual(one.windows(), ['library.html'], 'installing alone puts nobody on the desktop');
  await choose(page, 'rowan');
  const buddy = await one.overlay();
  const alive = () => buddy.evaluate(() => { const c = document.querySelector('canvas'); return c && c.style.visibility !== 'hidden'; });
  const driver = await buddy.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); return gl ? gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : null; });
  t.diagnostic(`Graphics: ${driver ?? 'no WebGL 2'}`);
  if (!driver && process.env.WEBGL_MAY_BE_MISSING) { // set only for a test computer known to have none: then the picture has to stay
    await until(() => one.said.some((text) => /^buddy: .*the still picture stays/.test(text)), 'the fallback');
    await until(() => buddy.evaluate(() => { const i = document.querySelector('img'); return i?.naturalWidth > 0 && i.style.visibility !== 'hidden'; }), 'the still picture');
  } else {
    // Without a graphics chip this can take a while.
    await until(alive, 'the moving model', 60_000).catch((error) => { throw new Error(`${error.message}. Graphics: ${driver}. The page said: ${one.said.join(' | ') || 'nothing'}`); });
  }

  // Looking at somebody else changes nothing on the desktop.
  await install(page, 'maomao');
  assert.equal(await page.textContent('#active'), 'Rowan');
  assert.match(buddy.url(), /character=rowan/);

  await one.pick('Size', 'Large');
  const before = await until(async () => { const b = await one.bounds(); return b.width === 360 && b; }, 'the large size');
  await choose(page, 'maomao');
  await until(() => /character=maomao/.test(buddy.url()), 'the switch');
  assert.deepEqual(await one.bounds(), before);
  assert.equal(one.windows().filter((w) => w === 'overlay.html').length, 1, 'one buddy at a time');
  await one.quit();
  assert.deepEqual({ character: 'maomao', size: 'large' }, (({ character, size }) => ({ character, size }))(await settings()));

  await goOffline();
  const two = await launch(), again = await two.library();
  assert.match((await two.overlay()).url(), /character=maomao/);
  assert.deepEqual(await two.bounds(), before);
  await again.waitForSelector(`${row('maomao')} .status-dot`);
  assert.equal(await again.textContent('#count'), '2 installed');
  await until(async () => /offline/i.test(await again.textContent('#list-note')), 'the offline note');
  await choose(again, 'rowan'); // switching needs no network either
  await until(async () => /character=rowan/.test((await two.overlay()).url()), 'the switch while offline');
});

test('a failed download explains itself, and trying again finishes it', async (t) => {
  let broken = true;
  const { launch } = await setup(t, { before: (request, response) => { if (broken && request.url.endsWith('model.iki')) { response.writeHead(503).end(); return true; } return false; } });
  const page = await (await launch()).library();
  await page.waitForSelector('.app-row');
  await page.click(row('zhongli'));
  await page.click('[data-do=install][data-id=zhongli]');
  await page.waitForSelector('#actions .problem');
  assert.match(await page.textContent('#actions .problem'), /connection was lost/);
  assert.match(await page.textContent(row('zhongli')), /Download failed/);
  broken = false;
  await page.click('[data-do=install]:has-text("Try again")');
  await page.waitForSelector('[data-do=choose][data-id=zhongli]');
});

test('the tray does everything while the library is closed', async (t) => {
  const { launch, command, settings } = await setup(t);
  const one = await launch(), page = await one.library();
  await page.waitForSelector('.app-row');
  await install(page, 'rowan'); await install(page, 'zhongli'); await choose(page, 'rowan');
  await one.overlay();
  await until(() => one.visible(), 'the buddy on screen');
  await page.click('[data-window=close]').catch(() => {}); // the page goes away under the click
  await until(() => one.windows().join() === 'overlay.html', 'only the buddy left');

  const items = await one.menu();
  assert.equal(items[0].label, 'Open Desk Buddies');
  assert.deepEqual(items.filter((i) => i.type === 'radio').map((i) => [i.label, i.checked]), [['Rowan', true], ['Zhongli', false]]);
  await one.pick('Zhongli');
  await until(async () => (await one.menu()).find((i) => i.label === 'Zhongli').checked, 'the switch');
  await until(async () => /character=zhongli/.test((await one.overlay()).url()), 'the new page');

  await one.pick('Hide buddy');
  await until(async () => !(await one.visible()), 'the buddy hidden');
  await one.pick('Show buddy');
  await until(() => one.visible(), 'the buddy back');
  await one.pick('Move buddy');
  assert.equal((await one.menu()).find((i) => i.label === 'Move buddy').checked, true);
  await one.pick('Move buddy');
  for (let i = 0; i < 5; i++) await one.pick('React to typing');
  await until(async () => (await settings()).typing === false, 'the choice saved');

  // Starting the app a second time opens the window of the first one.
  const second = spawn(PACKAGED ?? (await import('electron')).default, command.args, { env: command.env, stdio: 'ignore' });
  await new Promise((done) => { second.once('exit', done); });
  await (await one.library()).waitForSelector('.app-row');
  await one.pick('Open Desk Buddies');
  assert.equal(one.windows().filter((w) => w === 'library.html').length, 1);
});

test('a login start brings the buddy and no window, and a lost character is no disaster', async (t) => {
  const { launch, profile, settings } = await setup(t);
  const one = await launch(), page = await one.library();
  await page.waitForSelector('.app-row');
  await install(page, 'rowan'); await choose(page, 'rowan');
  await one.overlay();
  await one.quit();
  if (process.platform !== 'darwin') { // macOS says this itself, there is no flag to pass
    const login = await launch('--at-login');
    await login.overlay();
    await pause(1000);
    assert.deepEqual(login.windows(), ['overlay.html']);
    await login.quit();
  }
  await fs.rm(path.join(profile, 'characters/rowan'), { recursive: true });
  const two = await launch(), after = await two.library();
  await until(async () => /no longer on this computer/.test(await after.textContent('#notice')), 'the explanation');
  assert.deepEqual(two.windows(), ['library.html']);
  assert.equal((await settings()).character, null);
});

test('removing the active character clears the desktop', async (t) => {
  const { launch, profile } = await setup(t);
  const one = await launch(), page = await one.library();
  await page.waitForSelector('.app-row');
  await install(page, 'rowan'); await choose(page, 'rowan');
  await one.overlay();
  await page.click('[data-do=remove]');
  await page.waitForSelector('[data-do=install]');
  await until(() => one.windows().join() === 'library.html', 'the buddy gone');
  assert.deepEqual(await fs.readdir(path.join(profile, 'characters')), []);
});

test('a link selects a character and does nothing else', async (t) => {
  const { launch } = await setup(t);
  const one = await launch('desk-buddies://character/zhongli'), page = await one.library();
  await page.waitForSelector(`${row('zhongli')}[aria-current=true]`);
  assert.equal(await page.textContent('#name'), 'Zhongli');
  assert.equal(await page.textContent('#count'), '0 installed');
});

test('an old app offers the new version, a current one does not', async (t) => {
  const real = JSON.parse(await fs.readFile(path.join(CDN, 'catalog/v1/catalog.json'), 'utf8'));
  let app = real.app;
  const { launch } = await setup(t, { before: (request, response) => { if (!request.url.startsWith('/catalog/')) return false; response.end(JSON.stringify({ ...real, app })); return true; } });
  const one = await launch(), page = await one.library();
  await page.waitForSelector('.app-row');
  assert.equal(await page.isVisible('#new-version'), false);
  await page.evaluate(() => window.library.do('refresh')); // makes a new menu: the first one may be older than our eyes on it
  assert.ok(!(await until(() => one.menu(), 'a tray menu')).some((i) => i.label?.startsWith('Get version')));

  await one.app.evaluate(({ shell }) => { globalThis.visited = []; shell.openExternal = async (to) => { globalThis.visited.push(to); }; });
  app = '99.0.0';
  // Opening asks for the list again. A question still on its way is not asked twice, so it may take a second try.
  await until(async () => { await one.pick('Open Desk Buddies'); return page.isVisible('#new-version'); }, 'the notice');
  await page.click('#new-version:has-text("Get version 99.0.0")');
  await one.pick('Get version 99.0.0');
  const visited = await until(() => one.app.evaluate(() => globalThis.visited.length === 2 && globalThis.visited), 'the browser');
  for (const to of visited) assert.match(to, /^http:\/\/[^/]+\/#download$/);
  if (process.env.PICTURES) await page.screenshot({ path: path.join(process.env.PICTURES, 'new-version.png') });
});
