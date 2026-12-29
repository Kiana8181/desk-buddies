// Ubuntu with GNOME on Wayland: offers to turn on our GNOME extension, says first what that does, and does it only
// after a yes. On every other system there is nothing to offer.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';

export const UUID = 'desk-buddies@kiana-hashemi.ir';
const LIST = ['org.gnome.shell', 'enabled-extensions'];
const WAIT_MS = 200, TRIES = 15;

const QUESTION = {
  type: 'question', buttons: ['Turn on', 'Not now'], defaultId: 1, cancelId: 1, noLink: true, title: 'Desk Buddies',
  message: 'Let your buddy react in all apps?',
  detail: `Ubuntu hides the cursor and typing in many apps, such as Chrome. To notice them, Desk Buddies needs its GNOME extension, which is already installed but turned off.

"Turn on" runs this command for you:
gnome-extensions enable ${UUID}
If GNOME has not noticed the extension yet, it is put on your list of enabled extensions instead, and starts at your next login.

The extension tells Desk Buddies where the cursor is and that something was pressed. It never knows which key.

You may have to log out and back in once. Desk Buddies will tell you, and will not do it for you.

With "Not now" your buddy will not follow the cursor or react to typing in some apps. Everything else works.

To turn it off again:
gnome-extensions disable ${UUID}`,
};
const LOG_OUT = { type: 'info', buttons: ['OK'], title: 'Desk Buddies', message: 'Almost done: log out and back in', detail: 'Save your work, log out of Ubuntu and log in again. Your buddy then reacts in all apps.' };
const FAILED = { type: 'error', buttons: ['OK'], title: 'Desk Buddies', message: 'The extension could not be turned on', detail: `Nothing was changed. You can try it yourself in a terminal:\ngnome-extensions enable ${UUID}` };

// socket: where the extension listens while it is on, or null on a system that does not need it.
// ask: shows a dialog and answers with the number of the button.
export function createExtension({ socket, ask, run = promisify(execFile), folder = `/usr/share/gnome-shell/extensions/${UUID}`, waitMs = WAIT_MS, warn = console.error }) {
  let fits = false, listed = false, asking = false;
  const on = () => fs.existsSync(socket);
  const names = async () => [...(await run('gsettings', ['get', ...LIST])).stdout.matchAll(/'([^']+)'/g)].map(([, name]) => name);

  // Is our extension there, and made for this GNOME?
  async function look() {
    if (!socket) return;
    try {
      const made = JSON.parse(fs.readFileSync(`${folder}/metadata.json`, 'utf8'))['shell-version'];
      const { stdout } = await run('gnome-shell', ['--version']);
      fits = made.includes(stdout.match(/(\d+)/)?.[1]);
      listed = fits && (await names()).includes(UUID);
    } catch { fits = false; } // another desktop, or an app that was not installed as a package
  }

  async function enable() {
    try { await run('gnome-extensions', ['enable', UUID]); }
    catch { // GNOME looks for new extensions only at login, so right after installing it does not know ours
      const all = await names();
      if (!all.includes(UUID)) await run('gsettings', ['set', ...LIST, `[${[...all, UUID].map((name) => `'${name}'`).join(', ')}]`]);
    }
    listed = true;
    for (let i = 0; i < TRIES && !on(); i++) await new Promise((done) => { setTimeout(done, waitMs); });
  }

  const offered = () => Boolean(socket) && fits && !listed && !on();
  return {
    look, offered,
    hint() {
      if (!socket || on()) return '';
      return listed ? 'Log out and back in once, and your buddy reacts in all apps.' : 'Your buddy cannot notice some apps on Wayland.';
    },
    async turnOn() {
      if (asking || !offered()) return;
      asking = true;
      try {
        if (await ask(QUESTION) !== 0) return;
        await enable();
        if (!on()) await ask(LOG_OUT);
      } catch (error) {
        warn('The GNOME extension could not be turned on:', error.message);
        await ask(FAILED);
      } finally { asking = false; }
    },
  };
}
