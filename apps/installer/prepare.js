// Runs once, while the Docker image is built. Makes one base per system: the whole app without any character.
// Everything slow (unpacking, compressing, signing 250 MB) happens here, so a download only adds the character.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as ResEdit from 'resedit';
import { VERSION } from './identity.js';

const [electronDir, base, system] = process.argv.slice(2);
const run = (cmd, args, options) => execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'inherit'], ...options });
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });

// The app itself, with only the native parts this system needs.
function addApp(dir, native) {
  copy('/repo/apps/desktop', `${dir}/apps/desktop`);
  copy('/repo/packages', `${dir}/packages`);
  for (const file of fs.globSync(`${dir}/**/{*.test.js,start.js}`)) fs.rmSync(file);
  const add = (name) => copy(`node_modules/${name}`, `${dir}/node_modules/${name}`);
  if (native.koffi) {
    add('koffi'); add(`@koromix/koffi-${native.koffi}`);
    const koffi = `${dir}/node_modules/koffi`;
    for (const extra of ['doc', 'vendor', 'CHANGELOG.md']) fs.rmSync(`${koffi}/${extra}`, { recursive: true, force: true });
    for (const file of fs.globSync(`${koffi}/**/*.{cc,hh,inc,S,asm,def}`)) fs.rmSync(file); // only the C++ parts: src/ also holds its JavaScript
  } else {
    add('uiohook-napi'); add('node-gyp-build');
    const hook = `${dir}/node_modules/uiohook-napi`;
    for (const extra of ['src', 'libuiohook', 'binding.gyp']) fs.rmSync(`${hook}/${extra}`, { recursive: true, force: true });
    for (const other of fs.readdirSync(`${hook}/prebuilds`)) if (other !== native.hook) fs.rmSync(`${hook}/prebuilds/${other}`, { recursive: true });
  }
  checkComplete(`${dir}/node_modules/${native.koffi ? 'koffi' : 'uiohook-napi'}`);
}

// Loads a trimmed package once, so a file that was removed by mistake stops the build here and not on a visitor's computer.
// The native part belongs to another system and cannot start on this one; that complaint is fine, a missing file is not.
function checkComplete(folder) {
  const code = `import { createRequire } from 'node:module';
    const file = createRequire(${JSON.stringify(`${folder}/`)}).resolve(${JSON.stringify(folder)});
    await import(file).catch((e) => { if (/MODULE_NOT_FOUND/.test(e.code)) { console.error(e.message); process.exit(1); } });`;
  run('node', ['--input-type=module', '-e', code]);
}
const unpack = (name, to) => { fs.mkdirSync(to, { recursive: true }); run('unzip', ['-q', `${electronDir}/${name}.zip`, '-d', to]); };
const onlyEnglish = (dir) => { for (const f of fs.readdirSync(`${dir}/locales`)) if (f !== 'en-US.pak') fs.rmSync(`${dir}/locales/${f}`); };

function linux() {
  const dir = `${base}/linux`;
  unpack('linux-x64', dir);
  onlyEnglish(dir);
  fs.rmSync(`${dir}/resources/default_app.asar`);
  fs.renameSync(`${dir}/electron`, `${dir}/desk-buddy`);
  addApp(`${dir}/resources/app`, { hook: 'linux-x64' });
}

function windows() {
  const dir = '/tmp/windows';
  unpack('win32-x64', dir);
  onlyEnglish(dir);
  fs.rmSync(`${dir}/resources/default_app.asar`);
  addApp(`${dir}/resources/app`, { hook: 'win32-x64' });
  // Windows shows these texts in Task Manager and in its warnings.
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(`${dir}/electron.exe`)), res = ResEdit.NtExecutableResource.from(exe);
  const info = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0], [language] = info.getAllLanguagesForStringValues();
  info.setStringValues(language, { ProductName: 'Desk Buddies', FileDescription: 'Desk Buddies', CompanyName: 'Desk Buddies', InternalName: 'desk-buddy', OriginalFilename: 'desk-buddy.exe' });
  info.setFileVersion(VERSION); info.setProductVersion(VERSION);
  info.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(`${dir}/desk-buddy.exe`, Buffer.from(exe.generate()));
  fs.rmSync(`${dir}/electron.exe`);
  // Packed well once. The character's own installer carries this file as it is.
  fs.mkdirSync(`${base}/windows`, { recursive: true });
  run('makensis', ['-V2', `-DFILES=${dir}`, `-DOUT=${base}/windows/payload.exe`, 'windows/payload.nsi'], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
}

function mac(arch) {
  const dir = `${base}/mac-${arch}`, app = `${dir}/Buddy.app/Contents`;
  unpack(`darwin-${arch}`, '/tmp/mac');
  fs.mkdirSync(dir, { recursive: true });
  run('mv', ['/tmp/mac/Electron.app', `${dir}/Buddy.app`]);
  fs.rmSync('/tmp/mac', { recursive: true });
  fs.rmSync(`${app}/Resources/default_app.asar`);
  fs.rmSync(`${app}/Resources/electron.icns`);
  fs.renameSync(`${app}/MacOS/Electron`, `${app}/MacOS/desk-buddy`);
  addApp(`${app}/Resources/app`, { koffi: `darwin-${arch}` });
  const plist = fs.readFileSync(`${app}/Info.plist`, 'utf8');
  fs.writeFileSync(`${app}/Info.plist`, plist
    .replace(/\s*<key>ElectronAsarIntegrity<\/key>\s*<dict>[\s\S]*?<\/dict>\s*<\/dict>/, '')
    .replace(/(<key>CFBundleExecutable<\/key>\s*<string>)[^<]*/, '$1desk-buddy'));
  // Electron's helper apps do not name their program, and the signing tool then leaves them unsealed.
  for (const helper of fs.readdirSync(`${app}/Frameworks`).filter((f) => f.endsWith('.app'))) {
    const file = `${app}/Frameworks/${helper}/Contents/Info.plist`, text = fs.readFileSync(file, 'utf8');
    if (!text.includes('CFBundleExecutable')) fs.writeFileSync(file, text.replace(/<dict>/, `<dict>\n\t<key>CFBundleExecutable</key>\n\t<string>${helper.slice(0, -4)}</string>`));
  }
  run('rcodesign', ['sign', `${dir}/Buddy.app`]); // signs the frameworks inside; the outer part is signed again per character
  run('zip', ['-qry9', `${dir}/base.zip`, 'Buddy.app'], { cwd: dir });
}

({ linux, windows, 'mac-arm64': () => mac('arm64'), 'mac-x64': () => mac('x64') })[system]();
