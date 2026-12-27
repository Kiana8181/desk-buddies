import { VERSION, files } from '../../../../apps/installer/files.js';

export const SITE_NAME = 'Desk Buddies';
export const GITHUB = 'https://github.com/Kiana8181/desk-buddies';
export const AUTHOR = 'https://kiana-hashemi.ir/';

// The installers are finished files of one release. Nothing is built when somebody clicks.
const from = (process.env.DOWNLOADS_URL || `${GITHUB}/releases/download/v${VERSION}`).replace(/\/$/, '');
const address = (name: string) => `${from}/${name}`;

// `detect` finds the visitor's own system, `next` is what to do with the file.
export const SYSTEMS = [
  {
    name: 'macOS', needs: 'macOS 13 or later', detect: 'Mac',
    files: [{ label: 'Apple silicon', url: address(files.macArm) }, { label: 'Intel', url: address(files.macIntel) }],
    next: 'Open the zip, move Desk Buddies to Applications and start it there. If macOS stops it, choose Open Anyway in System Settings, Privacy & Security.',
  },
  {
    name: 'Windows', needs: 'Windows 10 or 11 · x64', detect: 'Win',
    files: [{ label: 'Download .exe', url: address(files.windows) }],
    next: 'Open the file. If Windows shows a blue warning, choose More info and then Run anyway.',
  },
  {
    name: 'Linux', needs: 'Debian or Ubuntu · x64 · X11', detect: 'Linux',
    files: [{ label: 'Download .deb', url: address(files.linux) }],
    next: 'Open the file with your software installer, or run: sudo apt install ./ followed by the file name.',
  },
];
