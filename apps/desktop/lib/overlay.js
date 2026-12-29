// The see-through window in the corner that the buddy lives in.
import { SIZES, fitInside, resizeAround, startBounds } from './settings.js';

const MOVE_STYLE = 'html { cursor: grab; border-radius: 18px; background: #c5b5f266; box-shadow: inset 0 0 0 3px #8f7be8; }';
const DRAG_STYLE = `${MOVE_STYLE} html { -webkit-app-region: drag; }`; // the system moves the window

export function createOverlay({ BrowserWindow, screen, settings, platform, preload, onChange = () => {} }) {
  let win = null, dragStyle = null, moving = false, grab = null;
  let wanted = false, seen = false; // wanted: the person's choice. seen: could anybody see it right now?

  const intoView = (bounds) => fitInside(bounds, screen.getDisplayMatching(bounds).workArea);
  function place(bounds) {
    const { x, y, width, height } = intoView(bounds);
    win.setBounds({ x, y, width, height });
    settings.set({ x, y });
  }
  const address = (id, version) => `buddy://app/apps/desktop/ui/overlay.html?character=${id}&version=${version}`;

  // A buddy nobody can see stops drawing, and Chromium may slow its page down as well. macOS also reports
  // "hide" when the screen sleeps or something covers the window, so the menu must not go by these events.
  function look(now) {
    if (!win || seen === now) return;
    seen = now;
    win.webContents.setBackgroundThrottling(!now);
    win.webContents.send('buddy:visible', now);
    onChange();
  }
  function reveal() { wanted = true; win.showInactive(); look(true); onChange(); }

  // Linux does not move a window that can never have the focus, so there we follow the mouse ourselves.
  function drag(_event, { type, button, globalX, globalY }) {
    if (type === 'mouseDown' && button === 'left' && moving) grab = { globalX, globalY, from: win.getBounds() };
    if (!grab) return;
    const to = { ...grab.from, x: Math.round(grab.from.x + globalX - grab.globalX), y: Math.round(grab.from.y + globalY - grab.globalY) };
    if (type === 'mouseMove') win.setBounds(to);
    if (type === 'mouseUp') { grab = null; place(to); }
  }

  function create() {
    win = new BrowserWindow({
      ...startBounds(settings.get(), screen),
      title: 'Desk Buddies',
      transparent: true, frame: false, hasShadow: false, resizable: false,
      focusable: false,   // never steals the keyboard from the app you are typing in
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      webPreferences: {
        preload,
        backgroundThrottling: false, // keep animating although the window is never focused
      },
    });
    win.setAlwaysOnTop(true, 'floating');
    win.setIgnoreMouseEvents(true);   // clicks pass through to whatever is underneath
    if (platform !== 'win32') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    win.on('show', () => look(wanted));
    win.on('hide', () => look(false));
    win.webContents.on('did-finish-load', () => { if (!seen && win) win.webContents.send('buddy:visible', false); }); // a new page starts out drawing
    if (platform === 'linux') win.webContents.on('before-mouse-event', drag);
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.once('ready-to-show', () => { if (win) reveal(); });
  }

  return {
    // The window stays where it is and as big as it is; only the character in it changes.
    async show(id, version) {
      if (moving) await this.toggleMove(); // the new page would lose the drag style
      if (!win) create();
      else if (!wanted) reveal();
      win.loadURL(address(id, version));
    },
    close() { win?.destroy(); win = null; moving = wanted = seen = false; dragStyle = grab = null; onChange(); },
    visible: () => wanted,
    seen: () => seen,
    moving: () => moving,
    send(event) { if (win && !win.isDestroyed()) win.webContents.send('buddy:event', event); },
    toggleVisible() {
      if (!win) return;
      if (!wanted) return reveal();
      wanted = false;
      win.hide();
      look(false);
      onChange();
    },

    // Normally clicks pass through the buddy. In move mode it catches them, and the
    // drag style tells the system to move the window with the mouse, except on Linux.
    async toggleMove() {
      if (!win) return;
      moving = !moving;
      grab = null;
      win.setIgnoreMouseEvents(!moving);
      onChange();
      if (moving) {
        win.showInactive();
        dragStyle = win.webContents.insertCSS(platform === 'linux' ? MOVE_STYLE : DRAG_STYLE);
      } else {
        place(win.getBounds());
        await win.webContents.removeInsertedCSS(await dragStyle);
      }
    },
    resize(size) {
      settings.set({ size });
      if (win) place(resizeAround(win.getBounds(), SIZES[size]));
      onChange();
    },
    backIntoView() { if (win) place(win.getBounds()); },
  };
}
