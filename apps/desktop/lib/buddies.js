// What the app does, without knowing about windows and menus: those come in from main.js.
import { SIZES } from './settings.js';
import { compareVersions } from '../../../packages/catalog/format.js';
import { buildRoster } from './roster.js';

export function createBuddies({ settings, library, catalog, installer, blobs, startup, input, pointer, overlay, view, version, extension = { look() {}, hint: () => '', offered: () => false }, warn = console.error }) {
  let active = null, typing = true, selected = null, notice = '', startupState = { on: false, possible: false, hint: '' };
  let queue = Promise.resolve(), pushing = null;

  // Installing, showing and removing change the same folders, so they take turns.
  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch((error) => { warn(error); say('That did not work. Try again.'); });
    return queue;
  };
  const nameOf = (id) => library.get(id)?.manifest.name ?? catalog.find(id)?.name ?? id;

  // The newest version of the app, if this one is older.
  const newer = () => { const latest = catalog.app(); return latest && compareVersions(latest, version) > 0 ? latest : null; };

  function state() {
    const characters = buildRoster({ catalog: catalog.characters(), categories: catalog.categories(), installed: library.list(), job: installer.job, active });
    return {
      characters, active, notice, limits: extension.hint(), offer: extension.offered(), newer: newer(), online: catalog.online(),
      selected: characters.some((c) => c.id === selected) ? selected : active ?? characters.find((c) => c.installed)?.id ?? characters[0]?.id ?? null,
      visible: overlay.visible(), startup: startupState,
    };
  }
  // A download reports hundreds of small steps. The window needs a few pictures a second.
  function push() { pushing ??= setTimeout(() => { pushing = null; view.show(state()); }, 40); }
  function menu() {
    view.menu({
      installed: library.list(), active, visible: overlay.visible(), moving: overlay.moving(),
      size: settings.get().size, typing, startup: startupState, newer: newer(),
    });
  }
  const changed = () => { menu(); push(); };
  const say = (text) => { notice = text; push(); };

  // Listen only while somebody on the desktop can be seen reacting.
  function listen() {
    const awake = active !== null && overlay.seen();
    if (awake) pointer.start(); else pointer.stop();
    return awake && typing ? input.start() : input.stop();
  }

  async function readStartup() {
    const hint = startup.obstacle(), on = await startup.isOn();
    startupState = { on, possible: !hint, hint: hint || (startup.needsApproval() ? 'Allow Desk Buddies in System Settings, General, Login Items.' : '') };
  }

  async function bring(id) {
    if (!library.has(id)) return false;
    if (!(await library.verify(id))) {
      if (id === active) leave();
      say(`${nameOf(id)}’s files are damaged. Download the character again.`);
      changed();
      return false;
    }
    active = id;
    settings.set({ character: id });
    await overlay.show(id, library.get(id).manifest.version);
    changed();
    return true;
  }
  function leave() {
    active = null;
    settings.set({ character: null });
    overlay.close();
    return listen();
  }

  const act = {
    open(id) { if (id) selected = id; view.open(); push(); return act.refresh(); },
    select(id) { selected = id; notice = ''; push(); },
    refresh: () => Promise.all([catalog.refresh(), extension.look()]).then(changed),
    getApp: () => { if (newer()) view.visit(catalog.url('#download')); }, // the website lives where the catalog does
    reactEverywhere: () => extension.turnOn().then(changed),
    choose: (id) => inTurn(async () => { notice = ''; if (await bring(id)) say(`${nameOf(id)} is on your desktop`); }),
    async install(id) {
      notice = '';
      if (await installer.install(id)) {
        await inTurn(async () => {
          say(`${nameOf(id)} installed`);
          if (id === active) await bring(id); // an update shows at once
          changed();
        });
        await blobs.tidy();
      }
    },
    cancel: (id) => installer.cancel(id),
    remove: (id) => inTurn(async () => {
      if (!library.has(id)) return;
      const name = nameOf(id);
      if (id === active) await leave();
      await library.remove(id);
      say(`${name} removed`);
      changed();
    }),
    toggleMove: () => overlay.toggleMove(),
    toggleVisible: () => overlay.toggleVisible(),
    resize(size) { if (Object.hasOwn(SIZES, size)) overlay.resize(size); },
    async toggleTyping() {
      typing = !typing;
      settings.set({ typing });
      changed();
      await listen();
    },
    toggleStartup: () => inTurn(async () => {
      const on = !startupState.on;
      await startup.set(on);
      settings.set({ startup: on });
      await readStartup();
      changed();
    }),
  };

  return {
    act, state,
    // The overlay appeared, went away or changed.
    overlayChanged() { changed(); return listen(); },
    downloadsChanged: push,
    typingFailed(error) { typing = false; warn('Typing reactions could not start:', error.message); say('Typing reactions could not start on this computer.'); changed(); },

    // atLogin: the system started us, so nobody asked for a window.
    async start({ atLogin = false, link = null } = {}) {
      typing = settings.get().typing;
      await Promise.all([library.scan(), catalog.open()]);
      const last = settings.get().character;
      if (last && !library.has(last)) say(`${nameOf(last)} is no longer on this computer. Choose a buddy.`);
      if (last && !(library.has(last) && await bring(last))) settings.set({ character: null });
      // Offered once. After that only the person changes it, here or in the system's own settings.
      if (settings.get().startup === null && !startup.obstacle()) {
        try { await startup.set(true); settings.set({ startup: true }); }
        catch (error) { warn('Run at startup could not be turned on:', error.message); }
      }
      await readStartup();
      if (atLogin) act.refresh(); else act.open(link);
      changed();
      await blobs.tidy();
    },
    async stop() { clearTimeout(pushing); pointer.stop(); await input.stop(); await settings.saved(); },
  };
}
