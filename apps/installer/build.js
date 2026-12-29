// Packs the app for one system: node build.js <linux|windows|mac-arm64|mac-x64> <folder with Electron's zips> <out>
// Runs inside the Dockerfile next to it, on Linux, for all four systems. It needs no screen.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';
import { ROOT } from '../../tools/root.js';
import { checkedAddress } from '../desktop/lib/catalog.js';
import { checkApp, checkBinary } from './check.js';
import { VERSION, files } from './files.js';
import { icns, ico, png } from './icons.js';

const [system, electron, out] = process.argv.slice(2);
const HERE = import.meta.dirname, NAME = 'Desk Buddies', ID = 'desk-buddies', BUNDLE = 'app.desk-buddies', WORK = '/tmp/pack';
const { CATALOG_URL = '', MAC_P12, MAC_P12_PASSWORD_FILE, NOTARY_KEY, WINDOWS_P12, WINDOWS_P12_PASSWORD_FILE } = process.env;
const run = (cmd, args, options) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...options });
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });
const remove = (...names) => names.forEach((n) => fs.rmSync(n, { recursive: true, force: true }));
const has = (file) => Boolean(file) && fs.existsSync(file) && fs.statSync(file).size > 0;
const unpack = (name, to) => { fs.mkdirSync(to, { recursive: true }); run('unzip', ['-q', `${electron}/${name}.zip`, '-d', to]); };

// The app itself, with only the native part this system needs, and proof that nothing is missing.
function addApp(dir, target) {
  copy(`${ROOT}/apps/desktop`, `${dir}/apps/desktop`);
  for (const name of ['engine', 'catalog', 'design']) copy(`${ROOT}/packages/${name}`, `${dir}/packages/${name}`);
  for (const file of fs.globSync(`${dir}/{apps,packages}/**/{*.test.js,start.js}`)) remove(file);
  const modules = `${dir}/node_modules`, add = (name) => copy(`${HERE}/node_modules/${name}`, `${modules}/${name}`);
  if (target.startsWith('darwin')) {
    add('koffi'); add(`@koromix/koffi-${target}`);
    remove(`${modules}/koffi/doc`, `${modules}/koffi/vendor`, `${modules}/koffi/CHANGELOG.md`);
    for (const file of fs.globSync(`${modules}/koffi/**/*.{cc,hh,inc,S,asm,def}`)) remove(file); // only the C++ parts: src/ also holds its JavaScript
  } else {
    add('uiohook-napi'); add('node-gyp-build');
    for (const extra of ['src', 'libuiohook', 'binding.gyp']) remove(`${modules}/uiohook-napi/${extra}`);
    for (const other of fs.readdirSync(`${modules}/uiohook-napi/prebuilds`)) if (other !== target) remove(`${modules}/uiohook-napi/prebuilds/${other}`);
  }
  // The name is also the folder of the settings, so it stays the same for good.
  fs.writeFileSync(`${dir}/package.json`, JSON.stringify({ name: ID, productName: NAME, version: VERSION, type: 'module', main: 'apps/desktop/main.js', deskBuddies: { released: true, catalog: CATALOG_URL } }));
  const { scripts, native } = checkApp(dir, target);
  console.log(`${target}: ${scripts} scripts complete, ${native} fits`);
}
const onlyEnglish = (dir) => { for (const f of fs.readdirSync(dir)) if (f !== 'en-US.pak') remove(`${dir}/${f}`); };

async function linux() {
  const root = `${WORK}/deb`, home = `${root}/opt/${ID}`;
  unpack('linux-x64', home);
  onlyEnglish(`${home}/locales`);
  remove(`${home}/resources/default_app.asar`);
  fs.renameSync(`${home}/electron`, `${home}/${ID}`);
  checkBinary(`${home}/${ID}`, 'linux-x64');
  addApp(`${home}/resources/app`, 'linux-x64');
  fs.writeFileSync(`${home}/resources/app/apps/desktop/icon.png`, await png(256));
  fs.chmodSync(`${home}/chrome-sandbox`, 0o4755); // Chromium's sandbox helper only works like this
  const write = (file, text, mode = 0o644) => { fs.mkdirSync(path.dirname(`${root}/${file}`), { recursive: true }); fs.writeFileSync(`${root}/${file}`, text, { mode }); };
  for (const size of [48, 128, 256, 512]) write(`usr/share/icons/hicolor/${size}x${size}/apps/${ID}.png`, await png(size));
  // Installed for everybody and off for everybody: each person turns it on, or not.
  copy(`${HERE}/linux`, `${root}/usr/share/gnome-shell/extensions`);
  // X11 on purpose: Wayland lets no app see typing elsewhere or stay on top.
  write(`usr/bin/${ID}`, `#!/bin/sh\nexec /opt/${ID}/${ID} --ozone-platform=x11 "$@"\n`, 0o755);
  write(`usr/share/applications/${ID}.desktop`, `[Desktop Entry]\nType=Application\nName=${NAME}\nGenericName=Desktop companion\nComment=A little company while you type\nExec=${ID} %u\nIcon=${ID}\nCategories=Utility;Amusement;\nKeywords=buddy;pet;companion;\nMimeType=x-scheme-handler/${ID};\nStartupWMClass=${ID}\nTerminal=false\n`);
  const size = parseInt(execFileSync('du', ['-sk', root], { encoding: 'utf8' }), 10);
  const depends = 'libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libatspi2.0-0t64 | libatspi2.0-0, libgbm1, libdrm2, libxss1, libxtst6, libxkbcommon-x11-0, libxinerama1, libnotify4, xdg-utils';
  write('DEBIAN/control', `Package: ${ID}\nVersion: ${VERSION}\nArchitecture: amd64\nMaintainer: Kiana Hashemi <noreply@kiana-hashemi.ir>\nHomepage: https://github.com/Kiana8181/desk-buddies\nInstalled-Size: ${size}\nDepends: ${depends}\nSection: misc\nPriority: optional\nDescription: animated companions that type with you\n A small character in the corner of your screen. It types when you type,\n follows your mouse and dozes off when you take a break.\n`);
  run('dpkg-deb', ['--root-owner-group', '-Zxz', '-z9', '--build', root, `${out}/${files.linux}`]);
}

async function windows() {
  const dir = `${WORK}/app`, target = `${out}/${files.windows}`;
  unpack('win32-x64', dir);
  onlyEnglish(`${dir}/locales`);
  remove(`${dir}/resources/default_app.asar`);
  checkBinary(`${dir}/electron.exe`, 'win32-x64');
  addApp(`${dir}/resources/app`, 'win32-x64');
  fs.writeFileSync(`${dir}/icon.ico`, await ico());
  // Windows shows this icon and these texts in the taskbar, the Task Manager and its warnings.
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(`${dir}/electron.exe`)), res = ResEdit.NtExecutableResource.from(exe);
  const info = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0], [language] = info.getAllLanguagesForStringValues();
  info.setStringValues(language, { ProductName: NAME, FileDescription: NAME, CompanyName: 'Kiana Hashemi', InternalName: ID, OriginalFilename: `${NAME}.exe`, LegalCopyright: 'Kiana Hashemi' });
  info.setFileVersion(VERSION); info.setProductVersion(VERSION);
  info.outputToResourceEntries(res.entries);
  const [group] = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, ResEdit.Data.IconFile.from(fs.readFileSync(`${dir}/icon.ico`)).icons.map((i) => i.data));
  res.outputResource(exe);
  fs.writeFileSync(`${dir}/${NAME}.exe`, Buffer.from(exe.generate()));
  remove(`${dir}/electron.exe`);
  const sign = (file) => {
    if (!has(WINDOWS_P12)) return;
    run('osslsigncode', ['sign', '-pkcs12', WINDOWS_P12, '-readpass', WINDOWS_P12_PASSWORD_FILE, '-n', NAME, '-h', 'sha256', '-ts', 'http://timestamp.digicert.com', '-in', file, '-out', `${file}.signed`]);
    fs.renameSync(`${file}.signed`, file);
  };
  sign(`${dir}/${NAME}.exe`);
  run('makensis', ['-V2', '-INPUTCHARSET', 'UTF8', `-DVERSION=${VERSION}`, `-DFILES=${dir}`, `-DOUT=${target}`, `${HERE}/windows/installer.nsi`], { stdio: 'inherit' });
  sign(target);
}

const mac = (arch) => async () => {
  const app = `${WORK}/${NAME}.app`, inside = `${app}/Contents`, target = `${out}/${arch === 'arm64' ? files.macArm : files.macIntel}`;
  unpack(`darwin-${arch}`, `${WORK}/electron`);
  run('mv', [`${WORK}/electron/Electron.app`, app]);
  remove(`${inside}/Resources/default_app.asar`, `${inside}/Resources/electron.icns`);
  for (const file of ['LICENSE', 'LICENSES.chromium.html']) copy(`${WORK}/electron/${file}`, `${inside}/Resources/${file}`);
  const words = `${inside}/Frameworks/Electron Framework.framework/Versions/A/Resources`;
  for (const f of fs.readdirSync(words)) if (f.endsWith('.lproj') && !f.startsWith('en')) remove(`${words}/${f}`);
  fs.renameSync(`${inside}/MacOS/Electron`, `${inside}/MacOS/${ID}`);
  checkBinary(`${inside}/MacOS/${ID}`, `darwin-${arch}`);
  addApp(`${inside}/Resources/app`, `darwin-${arch}`);
  fs.writeFileSync(`${inside}/Resources/icon.icns`, await icns());

  let plist = fs.readFileSync(`${inside}/Info.plist`, 'utf8').replace(/\s*<key>ElectronAsarIntegrity<\/key>\s*<dict>[\s\S]*?<\/dict>\s*<\/dict>/, '');
  const put = (key, value) => {
    plist = plist.replace(new RegExp(`\\s*<key>${key}</key>\\s*(<string>[^<]*</string>|<true/>|<false/>)`), '');
    plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, () => `<key>${key}</key>${value}\n</dict>\n</plist>\n`);
  };
  const text = (v) => `<string>${v}</string>`;
  put('CFBundleExecutable', text(ID));
  put('CFBundleIdentifier', text(BUNDLE));
  put('CFBundleName', text(NAME)); put('CFBundleDisplayName', text(NAME));
  put('CFBundleIconFile', text('icon.icns'));
  put('CFBundleShortVersionString', text(VERSION)); put('CFBundleVersion', text(VERSION));
  put('LSApplicationCategoryType', text('public.app-category.entertainment'));
  put('LSUIElement', '<true/>'); // lives in the menu bar; the Dock shows it while the library is open
  put('CFBundleURLTypes', `<array><dict><key>CFBundleURLName</key>${text(BUNDLE)}<key>CFBundleURLSchemes</key><array>${text(ID)}</array></dict></array>`);
  fs.writeFileSync(`${inside}/Info.plist`, plist);
  // Electron's helper apps do not name their program, and the signing tool then leaves them unsealed.
  const helpers = fs.readdirSync(`${inside}/Frameworks`).filter((f) => f.endsWith('.app'));
  for (const helper of helpers) {
    const file = `${inside}/Frameworks/${helper}/Contents/Info.plist`, own = fs.readFileSync(file, 'utf8');
    if (!own.includes('CFBundleExecutable')) fs.writeFileSync(file, own.replace(/<dict>/, `<dict>\n\t<key>CFBundleExecutable</key>\n\t<string>${helper.slice(0, -4)}</string>`));
  }

  // Without a certificate the seal has no name on it ("ad hoc"). Apple silicon accepts that after a warning.
  const signing = ['sign'];
  if (has(MAC_P12)) {
    signing.push('--p12-file', MAC_P12, '--p12-password-file', MAC_P12_PASSWORD_FILE);
    for (const scope of ['', ...helpers.map((h) => `Contents/Frameworks/${h}:`)]) signing.push('--code-signature-flags', `${scope}runtime`, '--entitlements-xml-path', `${scope}${HERE}/mac/entitlements.plist`);
  }
  run('rcodesign', [...signing, app]);
  if (has(NOTARY_KEY)) run('rcodesign', ['notary-submit', '--api-key-file', NOTARY_KEY, '--staple', app], { stdio: 'inherit' });
  run('zip', ['-qry9', target, `${NAME}.app`], { cwd: WORK });
};

const systems = { linux, windows, 'mac-arm64': mac('arm64'), 'mac-x64': mac('x64') };
if (!Object.hasOwn(systems, system)) throw new Error(`Unknown system: ${system}`);
checkedAddress(CATALOG_URL); // an app that asks the wrong address can never be repaired from here
fs.mkdirSync(out, { recursive: true });
await systems[system]();
for (const f of fs.readdirSync(out)) console.log(`${f}: ${(fs.statSync(`${out}/${f}`).size / 1e6).toFixed(1)} MB`);
