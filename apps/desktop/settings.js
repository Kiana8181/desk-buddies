// What we remember between launches. Pure functions on top, file access below.
import fs from 'node:fs';

export const SIZES = {
  small: { width: 180, height: 208 },
  medium: { width: 260, height: 300 },
  large: { width: 360, height: 416 },
};
export const CHARACTERS = { rowan: 'Rowan' };

// The file may be old, broken or edited by hand, so accept only values we know.
export function cleanSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const placed = Number.isFinite(r.x) && Number.isFinite(r.y);
  return {
    character: Object.hasOwn(CHARACTERS, r.character) ? r.character : 'rowan',
    size: Object.hasOwn(SIZES, r.size) ? r.size : 'medium',
    x: placed ? Math.round(r.x) : null, // null means "bottom right corner"
    y: placed ? Math.round(r.y) : null,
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

export function readSettings(file) {
  try { return cleanSettings(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch { return cleanSettings(null); } // first launch, or an unreadable file
}

export function writeSettings(file, settings) {
  // Write a copy, then swap it in: a crash halfway never leaves half a file.
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(settings, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}
