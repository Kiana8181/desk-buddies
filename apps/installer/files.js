// The names of the finished installers, for the release and for the links on the website.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../tools/root.js';

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/installer/package.json'), 'utf8')).version;
export const files = {
  windows: `Desk-Buddies-${VERSION}-windows-x64.exe`,
  linux: `desk-buddies_${VERSION}_amd64.deb`,
  macArm: `Desk-Buddies-${VERSION}-mac-apple-silicon.zip`,
  macIntel: `Desk-Buddies-${VERSION}-mac-intel.zip`,
};
