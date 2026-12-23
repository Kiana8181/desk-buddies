// One character + one base = one installer. Runs when somebody clicks Download.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { VERSION, identity, packageJson } from './identity.js';
import { icns, ico, png } from './icons.js';
import { rebuildZip } from './zip.js';

const exec = promisify(execFile);
const run = (cmd, args, options) => exec(cmd, args, { timeout: 120_000, maxBuffer: 16e6, ...options }); // a list of words, never a shell line
const copy = (from, to) => fs.cp(from, to, { recursive: true, verbatimSymlinks: true });

// The only part that differs between two characters. scene.svg belongs to the website.
async function addCharacter(app, who, source) {
  const to = `${app}/characters/${who.id}`;
  await fs.mkdir(to, { recursive: true });
  for (const file of ['manifest.json', 'model.iki', 'picture.webp']) await fs.copyFile(`${source}/${file}`, `${to}/${file}`);
  await fs.writeFile(`${app}/package.json`, packageJson(who));
}

const DEPENDS = 'libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libatspi2.0-0t64 | libatspi2.0-0, libgbm1, libdrm2, libxss1, libxtst6, libxkbcommon-x11-0, libxinerama1, libnotify4, xdg-utils';

async function linux({ who, source, base, work, out }) {
  const root = `${work}/deb`, home = `${root}/opt/desk-buddies/${who.id}`;
  await copy(`${base}/linux`, home);
  await fs.chmod(`${home}/chrome-sandbox`, 0o4755); // Chromium's sandbox helper only works like this
  await addCharacter(`${home}/resources/app`, who, source);
  const write = async (file, text, mode = 0o644) => { await fs.mkdir(path.dirname(`${root}/${file}`), { recursive: true }); await fs.writeFile(`${root}/${file}`, text, { mode }); };
  await write(`usr/share/icons/hicolor/256x256/apps/${who.app}.png`, await png(`${source}/picture.webp`, who.scene, 256));
  // X11 on purpose: Wayland lets no app see typing elsewhere or stay on top.
  await write(`usr/bin/${who.app}`, `#!/bin/sh\nexec /opt/desk-buddies/${who.id}/desk-buddy --ozone-platform=x11 "$@"\n`, 0o755);
  await write(`usr/share/applications/${who.app}.desktop`, `[Desktop Entry]\nType=Application\nName=${who.name}\nComment=A Desk Buddy that types when you type\nExec=${who.app}\nIcon=${who.app}\nCategories=Utility;Amusement;\nTerminal=false\n`);
  const { stdout } = await run('du', ['-sk', root]);
  await write('DEBIAN/control', `Package: ${who.app}\nVersion: ${VERSION}\nArchitecture: amd64\nMaintainer: Desk Buddies <noreply@localhost>\nInstalled-Size: ${parseInt(stdout, 10)}\nDepends: ${DEPENDS}\nSection: misc\nPriority: optional\nDescription: ${who.name}, a Desk Buddy\n ${who.tagline || 'An animated character for the corner of your screen.'}\n`);
  await run('dpkg-deb', ['--root-owner-group', '-Zzstd', '-z9', '--build', root, out]);
}

async function windows({ who, source, base, work, out }) {
  await addCharacter(`${work}/app`, who, source);
  await fs.writeFile(`${work}/icon.ico`, await ico(`${source}/picture.webp`, who.scene));
  const set = { NAME: who.name, ID: who.id, APP: who.app, VERSION, WORK: work, PAYLOAD: `${base}/windows/payload.exe`, OUT: out };
  await run('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', ...Object.entries(set).map(([k, v]) => `-D${k}=${v}`), path.resolve(import.meta.dirname, 'windows/installer.nsi')]);
}

const mac = (arch) => async ({ who, source, base, work, out }) => {
  const app = `${work}/${who.name}.app`, inside = `${app}/Contents`;
  await copy(`${base}/mac-${arch}/Buddy.app`, app);
  await addCharacter(`${inside}/Resources/app`, who, source);
  await fs.writeFile(`${inside}/Resources/icon.icns`, await icns(`${source}/picture.webp`, who.scene));
  let plist = await fs.readFile(`${inside}/Info.plist`, 'utf8');
  const put = (key, value) => {
    plist = plist.replace(new RegExp(`\\s*<key>${key}</key>\\s*(<string>[^<]*</string>|<true/>|<false/>)`), '');
    plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, () => `<key>${key}</key>${value}\n</dict>\n</plist>\n`);
  };
  const text = (v) => `<string>${v}</string>`; // identity.js leaves no < or & in a name
  put('CFBundleIdentifier', text(`app.desk-buddies.${who.id}`));
  put('CFBundleName', text(who.name)); put('CFBundleDisplayName', text(who.name));
  put('CFBundleIconFile', text('icon.icns'));
  put('CFBundleShortVersionString', text(VERSION)); put('CFBundleVersion', text(VERSION));
  put('LSUIElement', '<true/>'); // lives in the menu bar, not in the Dock
  await fs.writeFile(`${inside}/Info.plist`, plist);
  // New files break the old seal, and an Apple silicon Mac refuses an app with a broken one. This seal has no
  // developer's name on it ("ad hoc"); that needs an Apple Developer account.
  await run('rcodesign', ['sign', '--shallow', app]);
  const changed = new Map(), root = `${who.name}.app/Contents`;
  const add = async (file, mode) => changed.set(`${root}/${file}`, { data: await fs.readFile(`${inside}/${file}`), mode });
  await add('MacOS/desk-buddy', 0o755);
  for (const f of ['Info.plist', '_CodeSignature/CodeResources', 'Resources/icon.icns', 'Resources/app/package.json', ...['manifest.json', 'model.iki', 'picture.webp'].map((n) => `Resources/app/characters/${who.id}/${n}`)]) await add(f);
  rebuildZip(`${base}/mac-${arch}/base.zip`, out, (name) => name.replace('Buddy.app', () => `${who.name}.app`), changed);
};

export const PLATFORMS = {
  windows: { build: windows, file: (w) => `${w.name} Setup.exe`, type: 'application/vnd.microsoft.portable-executable' },
  linux: { build: linux, file: (w) => `${w.app}_${VERSION}_amd64.deb`, type: 'application/vnd.debian.binary-package' },
  'mac-arm': { build: mac('arm64'), file: (w) => `${w.name} (Apple silicon).zip`, type: 'application/zip' },
  'mac-intel': { build: mac('x64'), file: (w) => `${w.name} (Intel).zip`, type: 'application/zip' },
};

export async function readCharacter(source, id) { return identity(id, JSON.parse(await fs.readFile(`${source}/manifest.json`, 'utf8'))); }
