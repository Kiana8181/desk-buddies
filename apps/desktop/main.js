// The main process: the only part that can talk to the operating system.
import { app, BrowserWindow, Menu, Tray, dialog, nativeImage, net, protocol, screen } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SIZES, fitInside, readCharacters, readSettings, resizeAround, writeSettings } from './settings.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SERVED = ['apps/desktop', 'packages', 'characters'].map((d) => path.join(ROOT, d) + path.sep);
const CHARACTERS = readCharacters(path.join(ROOT, 'characters'));
// An installed app holds one character and carries its name; during development there may be many.
const ONLY = Object.keys(CHARACTERS).length === 1 ? Object.values(CHARACTERS)[0] : null;
const TITLE = ONLY ?? 'Desk Buddies';
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

let win, tray;
let settings;       // { character, size, x, y }
let moveStyle = null; // set while the buddy can be dragged
let stopInput = null; // a function while we react to typing, null otherwise

// Pages get a real origin (buddy://app) instead of file://, and can only read three folders.
protocol.registerSchemesAsPrivileged([
  { scheme: 'buddy', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serveFiles() {
  protocol.handle('buddy', (request) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(request.url).pathname));
    if (!SERVED.some((dir) => file.startsWith(dir))) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

const send = (event) => { if (win && !win.isDestroyed()) win.webContents.send('buddy:event', event); };

function startBounds() {
  const size = SIZES[settings.size];
  if (settings.x === null) {
    const { workArea } = screen.getPrimaryDisplay();
    return { ...size, x: workArea.x + workArea.width - size.width - 16, y: workArea.y + workArea.height - size.height };
  }
  return intoView({ ...size, x: settings.x, y: settings.y });
}

const intoView = (bounds) => fitInside(bounds, screen.getDisplayMatching(bounds).workArea);

function save(changes) {
  settings = { ...settings, ...changes };
  try { writeSettings(settingsFile(), settings); }
  catch (error) { console.error('Settings were not saved:', error.message); }
}

function place(bounds) {
  const { x, y, width, height } = intoView(bounds);
  win.setBounds({ x, y, width, height });
  save({ x, y });
}

function createWindow() {
  win = new BrowserWindow({
    ...startBounds(),
    transparent: true, frame: false, hasShadow: false, resizable: false,
    focusable: false,   // never steals the keyboard from the app you are typing in
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      backgroundThrottling: false, // keep animating although the window is never focused
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true);   // clicks pass through to whatever is underneath
  if (process.platform !== 'win32') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.once('ready-to-show', () => win.showInactive());
  loadCharacter();
}

const loadCharacter = () => win.loadURL(`buddy://app/apps/desktop/index.html?character=${settings.character}`);

// The cursor position needs no permission, so the buddy follows the mouse from the first second.
function followCursor() {
  let previous = '';
  setInterval(() => {
    const point = screen.getCursorScreenPoint();
    if (previous === `${point.x},${point.y}`) return;
    previous = `${point.x},${point.y}`;
    const { bounds } = screen.getDisplayNearestPoint(point);
    send({
      type: 'pointerMove',
      x: ((point.x - bounds.x) / bounds.width) * 2 - 1,
      y: ((point.y - bounds.y) / bounds.height) * 2 - 1,
    });
  }, 33);
}

// Keys and clicks from every app. Each system has its own way, both speak the same events.
async function listenToKeys() {
  try {
    const { startInput } = await import(process.platform === 'darwin' ? './input-mac.js' : './input-hook.js');
    stopInput = startInput(send);
  } catch (error) {
    dialog.showErrorBox('Typing reactions could not start', String(error?.message ?? error));
  }
  refreshMenu();
}

function toggleTyping() {
  if (!stopInput) return listenToKeys();
  stopInput();
  stopInput = null;
  send({ type: 'release' });
  refreshMenu();
}

// Normally clicks pass through the buddy. In move mode it catches them, and the
// drag style tells the system to move the window with the mouse.
async function toggleMove() {
  if (moveStyle) {
    const style = moveStyle;
    moveStyle = null;
    win.setIgnoreMouseEvents(true);
    place(win.getBounds());
    await win.webContents.removeInsertedCSS(style);
  } else {
    win.showInactive();
    win.setIgnoreMouseEvents(false);
    moveStyle = await win.webContents.insertCSS(
      'html { -webkit-app-region: drag; border-radius: 18px; background: #c5b5f266; box-shadow: inset 0 0 0 3px #8f7be8; }');
  }
  refreshMenu();
}

async function changeCharacter(id) {
  if (moveStyle) await toggleMove(); // the new page would lose the drag style
  save({ character: id });
  loadCharacter();
  refreshMenu();
}

function changeSize(size) {
  save({ size });
  place(resizeAround(win.getBounds(), SIZES[size]));
  refreshMenu();
}

function refreshMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(ONLY ? [] : [...Object.entries(CHARACTERS).map(([id, label]) => ({
      label, type: 'radio', checked: id === settings.character,
      click: () => changeCharacter(id),
    })), { type: 'separator' }]),
    { label: 'Move buddy', type: 'checkbox', checked: Boolean(moveStyle), click: toggleMove },
    { label: 'Size', submenu: Object.keys(SIZES).map((size) => ({
      label: size[0].toUpperCase() + size.slice(1), type: 'radio', checked: size === settings.size,
      click: () => changeSize(size),
    })) },
    { label: 'React to typing', type: 'checkbox', checked: Boolean(stopInput), click: toggleTyping },
    { label: 'Show or hide', click: () => (win.isVisible() ? win.hide() : win.showInactive()) },
    { type: 'separator' },
    { label: `Quit ${TITLE}`, role: 'quit' },
  ]));
}

// A second copy hands over to the first one, which says so instead of staying silent.
app.on('second-instance', () => {
  win?.showInactive();
  dialog.showMessageBox({ message: `${TITLE} is already running`, detail: `Look for the moon icon ${process.platform === 'darwin' ? 'in the menu bar' : 'in the system tray'}.` });
});

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  app.dock?.hide();
  settings = readSettings(settingsFile(), CHARACTERS);
  serveFiles();
  createWindow();
  screen.on('display-removed', () => place(win.getBounds()));
  tray = new Tray(nativeImage.createFromPath(path.join(import.meta.dirname, 'tray.png')));
  tray.setToolTip(TITLE);
  refreshMenu();
  followCursor();
  listenToKeys();
});

app.on('will-quit', () => { stopInput?.(); });
