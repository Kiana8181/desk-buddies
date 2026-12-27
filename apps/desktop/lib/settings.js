// What we remember between launches, and the arithmetic of places on the screen.
import { isId } from '../../../packages/catalog/format.js';
import { readJson, writeWhole } from './files.js';

export const SIZES = {
  small: { width: 180, height: 208 },
  medium: { width: 260, height: 300 },
  large: { width: 360, height: 416 },
};

// The file may be old, broken or edited by hand, so accept only values we know.
export function cleanSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const placed = Number.isFinite(r.x) && Number.isFinite(r.y);
  return {
    character: isId(r.character) ? r.character : null, // whoever was on the desktop last
    size: Object.hasOwn(SIZES, r.size) ? r.size : 'medium',
    x: placed ? Math.round(r.x) : null, // null means "bottom right corner"
    y: placed ? Math.round(r.y) : null,
    typing: r.typing !== false,
    startup: typeof r.startup === 'boolean' ? r.startup : null, // null: never decided, so the first run may turn it on
  };
}

// Keep the whole buddy visible, for example after a monitor was unplugged.
export function fitInside(bounds, area) {
  const limit = (value, start, room) => Math.min(Math.max(value, start), start + Math.max(0, room));
  return {
    ...bounds,
    x: limit(bounds.x, area.x, area.width - bounds.width),
    y: limit(bounds.y, area.y, area.height - bounds.height),
  };
}

// Grow or shrink around the bottom centre, so the desk stays where it was.
export function resizeAround(bounds, size) {
  return {
    ...size,
    x: Math.round(bounds.x + (bounds.width - size.width) / 2),
    y: bounds.y + bounds.height - size.height,
  };
}

// Where the buddy sits when the app starts.
export function startBounds({ size, x, y }, screen) {
  const box = SIZES[size];
  if (x === null) {
    const { workArea } = screen.getPrimaryDisplay();
    return { ...box, x: workArea.x + workArea.width - box.width - 16, y: workArea.y + workArea.height - box.height };
  }
  const bounds = { ...box, x, y };
  return fitInside(bounds, screen.getDisplayMatching(bounds).workArea);
}

export async function openSettings(file, { warn = console.error } = {}) {
  let values;
  try { values = cleanSettings(await readJson(file)); }
  catch { values = cleanSettings(null); } // first launch, or an unreadable file
  let writing = Promise.resolve();
  return {
    get: () => values,
    // The new value counts at once. Writing happens one after the other, so the last change is the one that stays.
    set(changes) {
      values = cleanSettings({ ...values, ...changes });
      const text = JSON.stringify(values, null, 2);
      writing = writing.then(() => writeWhole(file, text)).catch((error) => warn('Settings were not saved:', error.message));
      return writing;
    },
    saved: () => writing,
  };
}
