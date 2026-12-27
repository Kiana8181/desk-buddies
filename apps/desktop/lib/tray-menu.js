// The menu behind the moon icon, as plain data. main.js turns it into a real menu.
import { SIZES } from './settings.js';

const capital = (word) => word[0].toUpperCase() + word.slice(1);

export function trayMenu({ installed, active, visible, moving, size, typing, startup, newer }, act) {
  const line = { type: 'separator' }, someone = active !== null;
  return [
    { label: 'Open Desk Buddies', click: () => act.open() },
    ...(newer ? [{ label: `Get version ${newer}`, click: () => act.getApp() }] : []),
    line,
    { label: 'Installed characters', enabled: false },
    ...(installed.length
      ? installed.map(({ id, name }) => ({ label: name, type: 'radio', checked: id === active, click: () => act.choose(id) }))
      : [{ label: 'None yet', enabled: false }]),
    line,
    { label: 'Move buddy', type: 'checkbox', checked: moving, enabled: someone && visible, click: () => act.toggleMove() },
    { label: 'Size', submenu: Object.keys(SIZES).map((name) => ({ label: capital(name), type: 'radio', checked: name === size, click: () => act.resize(name) })) },
    { label: 'React to typing', type: 'checkbox', checked: typing, click: () => act.toggleTyping() },
    { label: someone && visible ? 'Hide buddy' : 'Show buddy', enabled: someone, click: () => act.toggleVisible() },
    line,
    { label: 'Run at startup', type: 'checkbox', checked: startup.on, enabled: startup.possible, click: () => act.toggleStartup() },
    { label: 'Quit Desk Buddies', click: () => act.quit() },
  ];
}
