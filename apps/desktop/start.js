// Starts the desktop app during development.
// On macOS a program started from a terminal borrows the terminal's identity, so
// macOS would check the permission of Terminal (or Claude) instead of Electron's.
// `open` starts it on its own, so the permission belongs to Electron alone.
import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron'; // outside Electron, this import is the path to its binary

const root = path.resolve(import.meta.dirname, '../..');
const extra = process.argv.slice(2);

if (process.platform === 'darwin') {
  const bundle = path.resolve(electron, '../../..'); // .../Electron.app
  spawn('open', ['-n', '-a', bundle, '--args', root, ...extra], { stdio: 'inherit' });
  console.log('Desk Buddies is starting. To close it: moon icon in the menu bar > Quit.');
} else {
  spawn(electron, [root, ...extra], { stdio: 'inherit' });
}
