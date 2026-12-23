export const SITE_NAME = 'Desk Buddies';

// A category appears on the site as soon as one character uses it.
export const CATEGORIES: Record<string, { name: string }> = {
  fantasy: { name: 'Fantasy' },
  animals: { name: 'Animals' },
  jobs: { name: 'Professions' },
  arcade: { name: 'Games' },
  scifi: { name: 'Science fiction' },
};

// Put the installer address in `url` when a build is released. Until then the
// site shows the status instead of a button that leads nowhere.
export const DOWNLOADS: { system: string; status: string; url: string | null }[] = [
  { system: 'macOS', status: 'Working. Installer in preparation.', url: null },
  { system: 'Windows', status: 'Built, not tested yet.', url: null },
  { system: 'Linux', status: 'Built for X11, not tested yet.', url: null },
];
