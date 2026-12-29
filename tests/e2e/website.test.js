// Visits the finished website in a real browser. Before: npm run build, and once: npx playwright install chromium
// The second half does the same with a hundred characters, made up here from the real ones.
import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { VERSION } from '../../apps/installer/files.js';
import { makeCrowd } from '../../tools/packs/fixture.js';
import { ROOT } from '../../tools/root.js';
import { serve } from '../../tools/serve.js';

const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
let browser;
before(async () => { browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }); });
after(() => browser.close());

// Opens a page and notes what it loads and what goes wrong.
async function visit(t, site, address, options = {}) {
  const context = await browser.newContext({ viewport: DESKTOP, ...options });
  t.after(() => context.close());
  const page = await context.newPage(), loaded = [], errors = [];
  page.setDefaultTimeout(10_000);
  page.on('request', (r) => { if (!r.url().startsWith('data:')) loaded.push(new URL(r.url()).pathname); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(site.address + address, { waitUntil: 'networkidle' });
  return { page, loaded, errors, of: (pattern) => loaded.filter((u) => pattern.test(u)) };
}
const alive = (page) => page.waitForFunction(() => document.querySelector('.actor canvas')?.style.visibility === '');

describe('the real website', () => {
  let site;
  before(async () => { site = await serve(path.join(ROOT, 'apps/web/dist')); });
  after(() => site.close());

  test('every page works on a desktop and on a phone', async (t) => {
    await Promise.all(['/', '/characters/', '/characters/rowan/', '/characters/maomao/', '/characters/zhongli/', '/privacy/', '/nobody/'].flatMap((address) => [DESKTOP, PHONE].map(async (viewport) => {
      const { page, errors } = await visit(t, site, address, { viewport, isMobile: viewport === PHONE, hasTouch: viewport === PHONE });
      const where = `${address} at ${viewport.width}`;
      assert.deepEqual(errors.filter((e) => !(address === '/nobody/' && /404/.test(e))), [], where);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${where} scrolls sideways`);
      assert.equal(await page.locator('h1').count(), 1, where);
      assert.equal(await page.locator('.install-panel').count(), address === '/' ? 1 : 0, `${where}: the installers are on the homepage only`);
      const footer = await page.locator('footer a').evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      for (const link of ['/characters/', '/privacy/', 'https://github.com/Kiana8181/desk-buddies', 'https://kiana-hashemi.ir/']) assert.ok(footer.includes(link), `${where}: ${link}`);
    })));
  });

  test('the homepage shows what the app can do', async (t) => {
    const { page } = await visit(t, site, '/');
    assert.deepEqual(await page.locator('.feature h3').allTextContents(), ['Size', 'Move your buddy', 'Hide or show', 'Run at startup', 'React to typing', 'Switch buddies']);
    await page.locator('.features').scrollIntoViewIfNeeded();
    await page.locator('.feature').last().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('.feature img')].every((i) => i.complete && i.naturalWidth > 0));
    assert.equal(await page.locator('.feature').locator('a, button, input').count(), 0, 'drawings are not controls');
  });

  test('no link inside the website leads nowhere', async (t) => {
    const { page } = await visit(t, site, '/'), seen = new Set(['/']), queue = ['/'];
    while (queue.length) {
      const from = queue.pop(), answer = await page.request.get(site.address + from);
      assert.equal(answer.status(), 200, from);
      for (const [, link] of (await answer.text()).matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) if (!seen.has(link)) { seen.add(link); queue.push(link); }
    }
    assert.ok(seen.has('/characters/rowan/'));
  });

  test('"Get the app" leads to finished files of this version', async (t) => {
    const { page } = await visit(t, site, '/characters/rowan/');
    await page.click('header a:has-text("Get the app")');
    await page.waitForURL('**/#download');
    const files = await page.locator('.install-panel a[href*="/download/"]').evaluateAll((links) => links.map((a) => a.href));
    assert.equal(files.length, 4);
    for (const file of files) assert.match(file, new RegExp(`^https://github\\.com/Kiana8181/desk-buddies/releases/download/v${VERSION}/[^/]*${VERSION}[^/]*$`));
  });

  test('the download for the visitor’s own computer stands out', async (t) => {
    const mac = 'Macintosh; Intel Mac OS X 10_15_7', cases = [
      ['Mac, chip known', mac, 'arm', ['Apple silicon']], ['Intel Mac, chip known', mac, 'x86', ['Intel']], ['Mac, chip unknown', mac, null, ['Apple silicon', 'Intel']],
      ['Windows', 'Windows NT 10.0; Win64; x64', 'x86', ['Download .exe']], ['Linux', 'X11; Linux x86_64', null, ['Download .deb']], ['Android', 'Linux; Android 15; Pixel 9', 'arm', []],
    ];
    await Promise.all(cases.map(async ([who, inside, chip, expected]) => {
      const context = await browser.newContext({ viewport: DESKTOP, userAgent: `Mozilla/5.0 (${inside}) AppleWebKit/537.36` });
      t.after(() => context.close());
      await context.addInitScript((architecture) => Object.defineProperty(navigator, 'userAgentData', { value: architecture ? { getHighEntropyValues: async () => ({ architecture }) } : undefined }), chip);
      const page = await context.newPage();
      await page.goto(site.address, { waitUntil: 'networkidle' });
      assert.deepEqual(await page.locator('.install-panel .btn.primary').allTextContents(), expected, who);
      if (process.env.PICTURES) await page.locator('#download').screenshot({ path: path.join(process.env.PICTURES, `${who}.png`) });
    }));
  });

  test('a character wakes up and reacts to typing', async (t) => {
    const { page } = await visit(t, site, '/characters/rowan/');
    await alive(page);
    const typing = () => page.evaluate(() => document.querySelector('[data-p=typing]').style.display !== 'none');
    assert.equal(await typing(), false);
    await page.keyboard.press('a');
    await page.waitForFunction(() => document.querySelector('[data-p=typing]').style.display !== 'none');
    assert.match(await page.locator('[data-find]').getAttribute('href'), /^desk-buddies:\/\/character\/rowan$/);
  });

  test('without a model the still picture stays', async (t) => {
    const context = await browser.newContext(); t.after(() => context.close());
    const page = await context.newPage();
    await page.route('**/*.iki', (route) => route.abort());
    await page.goto(`${site.address}/characters/rowan/`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.actor img').evaluate((i) => i.naturalWidth > 0 && i.style.visibility !== 'hidden'), true);
  });
});

describe('with a hundred characters', () => {
  let site;
  before(async () => {
    const crowd = path.join(ROOT, 'build/crowd'), env = { ...process.env, CHARACTERS_DIR: path.join(crowd, 'characters'), BUILD_DIR: crowd, ASTRO_TELEMETRY_DISABLED: '1' };
    if (!process.env.KEEP_CROWD) {
      await fs.rm(crowd, { recursive: true, force: true });
      await makeCrowd(env.CHARACTERS_DIR, 100);
      execFileSync(process.execPath, [path.join(ROOT, 'tools/packs/build.js')], { env, stdio: 'ignore' });
      execFileSync('pnpm', ['exec', 'astro', 'build', '--outDir', path.join(crowd, 'site')], { cwd: path.join(ROOT, 'apps/web'), env, stdio: 'ignore', shell: process.platform === 'win32' });
    }
    site = await serve(path.join(crowd, 'site'));
  });
  after(() => site.close());

  test('the homepage loads a few pictures and no model', async (t) => {
    const { of, loaded, page } = await visit(t, site, '/');
    assert.deepEqual([of(/\.iki$/).length, of(/list\.json|catalog/).length], [0, 0]);
    assert.ok(loaded.length <= 16, loaded.join('\n'));
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForLoadState('networkidle');
    assert.ok(of(/^\/art\//).length <= 6, of(/^\/art\//).join('\n'));
    assert.equal(await page.locator('.card').count(), 3);
  });

  test('the gallery shows a page at a time', async (t) => {
    const { page, of } = await visit(t, site, '/characters/');
    assert.equal(await page.locator('[data-pages] .card').count(), 12);
    assert.ok(of(/^\/art\//).length <= 12);
    assert.deepEqual([of(/\.iki$/).length, of(/scene\.svg$/).length, of(/list\.json/).length], [0, 0, 0]);
    await page.click('[data-pages] a[rel=next], [data-pages] a:has-text("Next")');
    await page.waitForURL('**/characters/2/');
    assert.equal(await page.locator('[data-pages] .card').count(), 12);
  });

  test('searching fetches one list, once, and finds everybody', async (t) => {
    const { page, of } = await visit(t, site, '/characters/');
    await page.fill('[data-gallery] input', 'buddy 9');
    await page.waitForSelector('[data-results] .card');
    assert.equal(await page.locator('[data-results] .card').count(), 11); // 9, and 90 to 99
    await page.fill('[data-gallery] input', 'buddy');
    await page.waitForFunction(() => document.querySelectorAll('[data-results] .card').length === 12);
    await page.click('[data-more]');
    assert.equal(await page.locator('[data-results] .card').count(), 24);
    await page.fill('[data-gallery] input', 'xyz');
    await page.waitForSelector('.nobody:not([hidden])');
    assert.equal(of(/list\.json/).length, 1);
    await page.fill('[data-gallery] input', 'buddy 99');
    await page.waitForFunction(() => document.querySelectorAll('[data-results] .card').length === 1);
    await page.click('[data-results] .card');
    await page.waitForURL('**/characters/buddy-099/');
    await page.goBack();
    await page.waitForFunction(() => document.querySelectorAll('[data-results] .card').length === 1);
  });

  test('one character’s page loads that one’s scene and model and nobody else’s', async (t) => {
    const { page, of } = await visit(t, site, '/characters/buddy-050/');
    await alive(page);
    assert.deepEqual(of(/^\/packs\//).sort(), ['/packs/buddy-050/1.0.0/model.iki', '/packs/buddy-050/1.0.0/scene.svg']);
  });
});
