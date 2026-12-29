// The main process: the only part that can talk to the operating system. It connects Electron to the modules in lib/.
import { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, net, protocol, screen, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isId } from '../../packages/catalog/format.js';
import { createBlobs } from './lib/blobs.js';
import { createBuddies } from './lib/buddies.js';
import { createCatalog } from './lib/catalog.js';
import { createExtension } from './lib/extension.js';
import { createGnome } from './lib/gnome.js';
import { createInput } from './lib/input.js';
import { createInstaller } from './lib/installer.js';
import { createLibrary } from './lib/library.js';
import { LINK_SCHEME, characterFromLink, linkIn } from './lib/links.js';
import { createOverlay } from './lib/overlay.js';
import { createPointer } from './lib/pointer.js';
import { typeOf, whatIsAt } from './lib/served.js';
import { openSettings } from './lib/settings.js';
import { createStartup } from './lib/startup.js';
import { trayMenu } from './lib/tray-menu.js';

const ROOT = path.resolve(import.meta.dirname, '../..');
const HERE = import.meta.dirname;
const PLATFORM = process.platform;
const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
// An installed app has its version in here. In the repository the installers' own file knows it.
const { deskBuddies: config = {}, version = read('apps/installer/package.json').version } = read('package.json');
const CATALOG = process.env.DESK_BUDDIES_CATALOG || config.catalog;
const RELEASED = config.released === true;
const profile = (...names) => path.join(app.getPath('userData'), ...names);

let buddies, tray, library = null, linkBeforeStart = null, ready = false, leaving = false;

// Pages get a real origin (buddy://app) instead of file://, and can only read what lib/served.js allows.
protocol.registerSchemesAsPrivileged([
  { scheme: 'buddy', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serveFiles({ installed, installer }) {
  const none = () => new Response('Not found', { status: 404 });
  protocol.handle('buddy', async (request) => {
    const what = whatIsAt(request.url, ROOT);
    if (!what) return none();
    try {
      const file = what.file ?? installed.file(what.character, what.name) ?? await installer.preview(what.character, what.name);
      if (!file) return none();
      const { body } = await net.fetch(pathToFileURL(file).toString());
      return new Response(body, { headers: { 'Content-Type': typeOf(what.file ?? what.name), 'Cache-Control': 'no-cache' } });
    } catch (error) {
      console.error('Could not serve', request.url, error.message);
      return new Response('Unavailable', { status: 503 });
    }
  });
}

function openLibrary() {
  if (library) {
    if (library.isMinimized()) library.restore();
    library.show();
    library.focus();
    return;
  }
  library = new BrowserWindow({
    width: 1170, height: 672, minWidth: 760, minHeight: 600, center: true,
    title: 'Desk Buddies', backgroundColor: '#1b1925', show: false,
    frame: false, // the page draws its own title bar, the same on every system
    icon: PLATFORM === 'linux' ? path.join(HERE, 'icon.png') : undefined,
    webPreferences: { preload: path.join(HERE, 'ui/library-preload.cjs') },
  });
  if (PLATFORM === 'darwin') { library.setWindowButtonVisibility(false); app.dock.show(); }
  library.webContents.on('will-navigate', (event) => event.preventDefault());
  library.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  library.once('ready-to-show', () => { library?.show(); library?.focus(); });
  // The window goes away completely, and with it the memory of its page. The buddy and the tray stay.
  library.on('closed', () => { library = null; if (PLATFORM === 'darwin') app.dock.hide(); });
  library.loadURL('buddy://app/apps/desktop/ui/library.html');
}

const view = {
  open: openLibrary,
  show(state) { if (library && !library.isDestroyed()) library.webContents.send('library:state', state); },
  menu(state) { tray?.setContextMenu(Menu.buildFromTemplate(trayMenu(state, { ...buddies.act, quit: () => app.quit() }))); },
  visit(address) { shell.openExternal(address).catch((error) => console.error('The browser did not open:', error.message)); },
};

// The library's page may ask for these things and nothing else.
function listenToLibrary() {
  const fromLibrary = (event) => library !== null && event.sender === library.webContents;
  const about = ['select', 'choose', 'install', 'cancel', 'remove'], plain = ['refresh', 'toggleStartup', 'getApp', 'reactEverywhere'];
  ipcMain.handle('library:do', (event, action, id) => {
    if (!fromLibrary(event)) return;
    if (about.includes(action) && isId(id)) buddies.act[action](id);
    else if (plain.includes(action)) buddies.act[action]();
  });
  ipcMain.handle('library:state', (event) => (fromLibrary(event) ? buddies.state() : null));
  ipcMain.handle('library:window', (event, action) => {
    if (!fromLibrary(event)) return;
    if (action === 'minimize') library.minimize();
    if (action === 'maximize') { if (library.isMaximized()) library.unmaximize(); else library.maximize(); }
    if (action === 'close') library.close();
    if (action === 'loginItems' && PLATFORM === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.LoginItems-Settings.extension');
  });
}

async function start() {
  if (PLATFORM === 'darwin') app.dock.hide();
  const settings = await openSettings(profile('settings.json'));
  const fetch = (address, options) => net.fetch(address, options);
  const catalog = createCatalog({ address: CATALOG, file: profile('catalog.json'), fetch });
  const installed = createLibrary({ dir: profile('characters') });
  const blobs = createBlobs({ dir: profile('downloads'), fetch });
  const installer = createInstaller({ catalog, blobs, library: installed, onChange: () => buddies.downloadsChanged() });
  const startup = createStartup({
    app, platform: PLATFORM, packaged: RELEASED, home: app.getPath('home'), env: process.env, args: process.argv,
    exe: PLATFORM === 'linux' ? '/usr/bin/desk-buddies' : process.execPath,
  });
  const overlay = createOverlay({ BrowserWindow, screen, settings, platform: PLATFORM, preload: path.join(HERE, 'ui/overlay-preload.cjs'), onChange: () => buddies.overlayChanged() });
  const cursor = createPointer({ screen, send: overlay.send });
  // Our GNOME extension opens this socket when it is turned on, and takes it away when it is turned off.
  const socket = PLATFORM === 'linux' && process.env.XDG_SESSION_TYPE === 'wayland' && process.env.XDG_RUNTIME_DIR
    ? path.join(process.env.XDG_RUNTIME_DIR, 'desk-buddies.sock') : null;
  const gnome = socket && createGnome({ path: socket, pointer: cursor, send: overlay.send, onChange: () => buddies.downloadsChanged() });
  const input = createInput({
    // Keys and clicks from every app. Each system has its own way, both speak the same events.
    async load() {
      const { startInput } = await import(PLATFORM === 'darwin' ? './lib/input-mac.js' : './lib/input-native.js');
      return { startInput: gnome ? gnome.withTaps(startInput) : startInput };
    },
    send: overlay.send,
    onError: (error) => buddies.typingFailed(error),
  });
  const pointer = gnome?.pointer ?? cursor;
  const extension = createExtension({ socket, ask: async (what) => (await (library ? dialog.showMessageBox(library, what) : dialog.showMessageBox(what))).response });
  buddies = createBuddies({ settings, library: installed, catalog, installer, blobs, startup, input, pointer, overlay, view, version, extension });

  serveFiles({ installed, installer });
  listenToLibrary();
  for (const change of ['display-removed', 'display-metrics-changed']) screen.on(change, () => overlay.backIntoView());
  tray = new Tray(nativeImage.createFromPath(path.join(HERE, 'tray.png')));
  tray.setToolTip('Desk Buddies');
  const atLogin = startup.atLogin();
  await buddies.start({ atLogin, link: linkBeforeStart ?? linkIn(process.argv) });
  // macOS also reports "activate" while the app is still starting. At login that must not open a window.
  setTimeout(() => { ready = true; }, atLogin ? 3000 : 0);
}

app.setName('Desk Buddies');
app.setAppUserModelId('app.desk-buddies'); // Windows: the installer's clean-up uses the same name
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // Opening the app again, from the Dock, Launchpad, the Start menu or a launcher, opens its window.
  app.on('second-instance', (_event, args) => buddies?.act.open(linkIn(args)));
  app.on('activate', () => { if (ready) buddies.act.open(); });
  app.on('open-url', (event, link) => {
    event.preventDefault();
    const id = characterFromLink(link);
    if (ready) buddies.act.open(id); else linkBeforeStart = id;
  });
  app.on('window-all-closed', () => {}); // the tray stays, with or without windows
  app.on('before-quit', (event) => {
    if (leaving || !buddies) return;
    event.preventDefault(); // settings first
    leaving = true;
    buddies.stop().finally(() => app.quit());
  });
  // The installers register the link as well; this covers an app that was only copied to its place.
  if (RELEASED) app.setAsDefaultProtocolClient(LINK_SCHEME);
  app.whenReady().then(start);
}
