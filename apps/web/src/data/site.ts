export const SITE_NAME = 'Desk Buddies';

// A category appears on the site as soon as one character uses it.
export const CATEGORIES: Record<string, { name: string }> = {
  fantasy: { name: 'Fantasy' },
  anime: { name: 'Anime' },
  genshin: { name: 'Genshin Impact' },
  animals: { name: 'Animals' },
  jobs: { name: 'Professions' },
  arcade: { name: 'Games' },
  scifi: { name: 'Science fiction' },
};

// One entry per system. `id` is the platform name of the installer service (apps/installer/build.js),
// `detect` finds the visitor's own system, `next` is what to do with the file: our apps carry no paid
// signature yet, so macOS and Windows ask before the first start.
export const SYSTEMS: { name: string; needs: string; detect: string; files: { id: string; label: string }[]; next: string }[] = [
  {
    name: 'macOS', needs: 'macOS 13 or newer', detect: 'Mac',
    files: [{ id: 'mac-arm', label: 'Apple silicon' }, { id: 'mac-intel', label: 'Intel' }],
    next: 'Open the zip, move the app to Applications and start it. macOS will say it does not know the maker: go to System Settings, Privacy & Security, and choose Open Anyway.',
  },
  {
    name: 'Windows', needs: 'Windows 10 or 11, 64-bit', detect: 'Win',
    files: [{ id: 'windows', label: 'Download' }],
    next: 'Open the file. If Windows shows a blue warning, choose More info and then Run anyway.',
  },
  {
    name: 'Linux', needs: 'Ubuntu, Debian and relatives, on X11', detect: 'Linux',
    files: [{ id: 'linux', label: 'Download .deb' }],
    next: 'Open the file with your software installer, or run: sudo apt install ./ followed by the file name.',
  },
];
