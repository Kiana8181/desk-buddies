// What the library says about a character. Kept apart from the page, so it can be tested without one.
import { megabytes } from '../../../packages/catalog/format.js';

export const percent = (part) => `${Math.floor(part * 100)}%`;

const ROW = {
  available: () => ({ text: 'Available', icon: 'download' }),
  downloading: (c) => ({ text: 'Downloading', badge: percent(c.progress) }),
  failed: () => ({ text: 'Download failed', icon: 'warning', bad: true }),
  installed: (c) => ({ text: c.update ? 'Update available' : 'Installed', icon: c.update ? 'download' : 'check' }),
  active: (c) => ({ text: c.update ? 'Update available' : 'Installed', active: true }),
  incompatible: () => ({ text: 'Needs a newer app', icon: 'lock' }),
};
export const rowWords = (character) => ROW[character.status](character);

// The buttons beside the name, most important first.
export function actionsFor(c) {
  const remove = { do: 'remove', label: 'Remove', look: 'ghost' };
  const update = c.update ? [{ do: 'install', label: `Update · ${megabytes(c.updateSize)}`, icon: 'download' }] : [];
  const retry = c.problem ? c.problem : '';
  switch (c.status) {
    case 'downloading': return { progress: c.progress, buttons: [{ do: 'cancel', label: 'Cancel', look: 'ghost' }] };
    case 'failed': return { problem: retry, buttons: [{ do: 'install', label: 'Try again', icon: 'download', look: 'primary' }] };
    case 'installed': return { problem: retry, buttons: [{ do: 'choose', label: 'Show on desktop', icon: 'monitor', look: 'primary' }, ...update, remove] };
    case 'active': return { problem: retry, onDesktop: true, buttons: [...update, remove] };
    case 'incompatible': return { problem: 'Update Desk Buddies to use this character.', buttons: [] };
    default: return { buttons: [{ do: 'install', label: `Download · ${megabytes(c.size)}`, icon: 'download', look: 'primary' }] };
  }
}

export function matches(character, filter, query) {
  if (filter === 'installed' && !character.installed) return false;
  return [character.name, character.role, character.category].join(' ').toLowerCase().includes(query.trim().toLowerCase());
}

export function listNote({ characters, online }, shown, filter, query) {
  if (!characters.length) return online === false ? { text: 'The library can’t be reached. Check your internet.', retry: true } : { text: online === null ? 'Loading…' : 'No characters yet.' };
  if (!shown && query.trim()) return { text: 'No characters found.' };
  if (!shown && filter === 'installed') return { text: 'Nothing installed yet. Pick a buddy under All.' };
  return online === false ? { text: 'You’re offline. Installed buddies still work.', retry: true } : null;
}
