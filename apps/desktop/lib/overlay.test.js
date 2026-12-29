import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createOverlay } from './overlay.js';
import { SIZES, cleanSettings } from './settings.js';

function setup(saved = {}, platform = 'linux') {
  const windows = [], area = { x: 0, y: 0, width: 1000, height: 800 }, changes = [];
  let values = cleanSettings(saved);
  const settings = { get: () => values, set: (c) => { values = { ...values, ...c }; } };
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super(); windows.push(this);
      Object.assign(this, { options, bounds: { x: options.x, y: options.y, width: options.width, height: options.height }, shown: false, sent: [], css: 0, log: [] });
      this.webContents = Object.assign(new EventEmitter(), {
        send: (...a) => this.sent.push(a), setBackgroundThrottling: (on) => { this.throttled = on; }, setWindowOpenHandler: (f) => { this.opens = f(); },
        insertCSS: async (style) => { this.css++; this.style = style; return 'key'; }, removeInsertedCSS: async (key) => { assert.equal(key, 'key'); this.css--; },
      });
    }
    setAlwaysOnTop() {} setVisibleOnAllWorkspaces() { this.everywhere = true; } setIgnoreMouseEvents(on) { this.through = on; }
    loadURL(url) { this.url = url; } isDestroyed() { return this.dead === true; } destroy() { this.dead = true; }
    showInactive() { this.shown = true; } hide() { this.shown = false; }
    getBounds() { return this.bounds; } setBounds(b) { this.bounds = b; }
  }
  const screen = { getPrimaryDisplay: () => ({ workArea: area }), getDisplayMatching: () => ({ workArea: area }) };
  const overlay = createOverlay({ BrowserWindow, screen, settings, platform, preload: 'p', onChange: () => changes.push(1) });
  return { overlay, windows, settings, area, changes };
}

test('one window for everybody: switching keeps its place and size', async () => {
  const { overlay, windows } = setup({ x: 40, y: 50, size: 'large' });
  await overlay.show('fern', '1.0.0');
  const [win] = windows;
  assert.deepEqual([win.shown, overlay.visible()], [false, false], 'nothing appears before it can be drawn');
  win.emit('ready-to-show');
  assert.deepEqual([win.shown, overlay.visible(), overlay.seen()], [true, true, true]);
  const before = win.getBounds();
  await overlay.show('moss', '2.0.0');
  assert.equal(windows.length, 1);
  assert.match(win.url, /character=moss&version=2\.0\.0$/);
  assert.deepEqual(win.getBounds(), before);
  assert.deepEqual([win.options.focusable, win.through, win.opens.action, win.everywhere], [false, true, 'deny', true]);
  let stopped = false; win.webContents.emit('will-navigate', { preventDefault() { stopped = true; } });
  assert.ok(stopped);
});

test('hiding rests the page, and showing somebody else brings the window back', async () => {
  const { overlay, windows } = setup();
  overlay.toggleVisible(); // nobody there yet
  await overlay.show('fern', '1'); const [win] = windows; win.emit('ready-to-show');
  overlay.toggleVisible();
  assert.deepEqual([win.shown, overlay.visible(), overlay.seen(), win.throttled], [false, false, false, true]);
  assert.deepEqual(win.sent.at(-1), ['buddy:visible', false]);
  overlay.toggleVisible();
  assert.deepEqual([win.shown, overlay.visible(), win.throttled], [true, true, false]);
  overlay.toggleVisible();
  await overlay.show('moss', '1');
  assert.equal(overlay.visible(), true);
});

test('a sleeping screen rests the page too, but is not the person’s choice', async () => {
  const { overlay, windows } = setup();
  await overlay.show('fern', '1'); const [win] = windows; win.emit('ready-to-show');
  win.emit('hide'); // what macOS says when the screen sleeps or is locked
  assert.deepEqual([overlay.visible(), overlay.seen()], [true, false]);
  win.sent.length = 0;
  win.webContents.emit('did-finish-load');
  assert.deepEqual(win.sent, [['buddy:visible', false]]);
  win.emit('show');
  assert.equal(overlay.seen(), true);
  win.sent.length = 0;
  win.webContents.emit('did-finish-load');
  assert.deepEqual(win.sent, []);
  overlay.toggleVisible(); win.emit('show'); // a late report
  assert.equal(overlay.seen(), false);
});

test('move mode catches the mouse, and remembers the place, inside the screen', async () => {
  const { overlay, windows, settings } = setup();
  await overlay.toggleMove(); assert.equal(overlay.moving(), false);
  await overlay.show('fern', '1'); const [win] = windows; win.emit('ready-to-show');
  await overlay.toggleMove();
  assert.deepEqual([overlay.moving(), win.through, win.css], [true, false, 1]);
  win.bounds = { ...win.bounds, x: 5000, y: -10 };
  await overlay.toggleMove();
  assert.deepEqual([overlay.moving(), win.through, win.css], [false, true, 0]);
  assert.deepEqual([settings.get().x, settings.get().y], [1000 - SIZES.medium.width, 0]);
  await overlay.toggleMove();
  await overlay.show('moss', '1');
  assert.deepEqual([overlay.moving(), win.css], [false, 0], 'a new page starts without the frame');
});

test('on Linux the buddy follows the mouse itself, only in move mode', async () => {
  const { overlay, windows, settings } = setup({ x: 100, y: 100 });
  await overlay.show('fern', '1'); const [win] = windows; win.emit('ready-to-show');
  const mouse = (type, globalX, globalY, button = 'left') => win.webContents.emit('before-mouse-event', {}, { type, globalX, globalY, button });
  const place = () => [win.bounds.x, win.bounds.y];
  mouse('mouseDown', 10, 10); mouse('mouseMove', 60, 60); mouse('mouseUp', 60, 60);
  assert.deepEqual(place(), [100, 100], 'not in move mode');
  await overlay.toggleMove();
  assert.doesNotMatch(win.style, /app-region/);
  mouse('mouseMove', 60, 60); mouse('mouseDown', 10, 10, 'right'); mouse('mouseMove', 60, 60);
  assert.deepEqual(place(), [100, 100], 'only the left button takes hold');
  mouse('mouseDown', 10, 10); mouse('mouseMove', 40, 5);
  assert.deepEqual(place(), [130, 95]);
  mouse('mouseUp', 5000, 5);
  assert.deepEqual([place(), settings.get().x], [[1000 - SIZES.medium.width, 95], 1000 - SIZES.medium.width], 'let go: remembered, inside the screen');
  mouse('mouseMove', 0, 0);
  assert.equal(win.bounds.y, 95, 'let go is let go');

  const mac = setup({}, 'darwin');
  await mac.overlay.show('fern', '1'); await mac.overlay.toggleMove();
  assert.match(mac.windows[0].style, /app-region: drag/);
  assert.equal(mac.windows[0].webContents.listenerCount('before-mouse-event'), 0, 'elsewhere the system does it');
});

test('sizes, lost monitors, events and closing', async () => {
  const { overlay, windows, settings, area } = setup({}, 'win32');
  overlay.resize('large'); overlay.backIntoView(); overlay.send({}); // nobody there: only remembered
  assert.equal(settings.get().size, 'large');
  await overlay.show('fern', '1'); const [win] = windows;
  assert.equal(win.everywhere, undefined);
  overlay.close(); win.emit('ready-to-show');
  assert.equal(overlay.visible(), false);
  overlay.close();
  await overlay.show('fern', '1'); const second = windows[1]; second.emit('ready-to-show');
  overlay.resize('small');
  assert.equal(second.bounds.width, SIZES.small.width);
  overlay.send({ type: 'keyDown' });
  assert.deepEqual(second.sent.at(-1), ['buddy:event', { type: 'keyDown' }]);
  Object.assign(area, { width: 300, height: 300 }); overlay.backIntoView();
  assert.ok(second.bounds.x + second.bounds.width <= 300);
  second.dead = true; second.sent.length = 0; overlay.send({}); assert.deepEqual(second.sent, []);
  createOverlay({ settings }).close(); // onChange is optional
});
