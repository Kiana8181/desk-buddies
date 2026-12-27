// The shape of a character pack and of the catalog, in one place. The pack builder, the website and the
// desktop app all use this file, and it needs nothing but JavaScript itself.
//
//   catalog/v1/catalog.json                 every character, small, checked for changes on each visit
//   packs/<id>/<version>/pack.json          the files of one version with their size and SHA-256
//   packs/<id>/<version>/<file>             never changes once it is published
//
// A pack is only data. Its manifest does end up inside SVG text, so every value is checked strictly here.

export const CATALOG_SCHEMA = 1;
export const CATALOG_PATH = 'catalog/v1/catalog.json';
// Raise this when a pack needs something an older app cannot do. Such an app then leaves the pack alone.
export const RUNTIME = 1;

export const PACK_FILES = ['manifest.json', 'model.iki', 'picture.webp', 'scene.svg', 'thumb.webp'];
export const LIMITS = { catalog: 4e6, descriptor: 20e3, file: 12e6, characters: 5000 };

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const VERSION = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
const SHA = /^[0-9a-f]{64}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

export const isId = (v) => typeof v === 'string' && ID.test(v);
export const isVersion = (v) => typeof v === 'string' && VERSION.test(v);
export const packPath = (id, version, file) => `packs/${id}/${version}/${file}`;

export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isRuntime = (v) => Number.isInteger(v) && v >= 1;
const isSize = (v, most) => Number.isInteger(v) && v > 0 && v <= most;
const isFile = (v, most) => isObject(v) && isSize(v.size, most) && SHA.test(v.sha256);
// A person reads these, so any language is fine. Control characters are not.
const isText = (v, most) => typeof v === 'string' && v.trim() !== '' && v.length <= most && !/\p{Cc}/u.test(v);
const isPoint = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 5000);

function check(problems) {
  if (problems.length) throw new Error(problems.join('; '));
}

// Returns only the fields we know, so nothing unchecked travels further.
export function parseManifest(raw) {
  const m = isObject(raw) ? raw : {}, scene = isObject(m.scene) ? m.scene : {}, desk = isObject(m.desk) ? m.desk : {};
  const colors = isObject(desk.colors) ? desk.colors : {}, seams = isObject(desk.seams) ? desk.seams : {};
  const problems = [], need = (ok, what) => { if (!ok) problems.push(`manifest: ${what}`); };

  need(isId(m.id), 'id');
  need(isVersion(m.version), 'version');
  need(isRuntime(m.runtime), 'runtime');
  need(isText(m.name, 40), 'name');
  need(isText(m.role, 60), 'role');
  need(isText(m.tagline, 120), 'tagline');
  need(isText(m.about, 600), 'about');
  need(isId(m.category), 'category');
  need(m.model === 'model.iki', 'model');
  need(m.picture === 'picture.webp', 'picture');
  need(Array.isArray(scene.sky) && scene.sky.length === 3 && scene.sky.every((c) => COLOR.test(c)), 'scene.sky');
  need(COLOR.test(scene.light), 'scene.light');
  const names = ['skin', 'skinInk', 'cloth', 'fold', 'lining', 'trim'];
  for (const name of names) need(COLOR.test(colors[name]), `desk.colors.${name}`);
  for (const name of ['type', 'mouse']) need(Array.isArray(seams[name]) && seams[name].length === 3 && seams[name].every(isPoint), `desk.seams.${name}`);
  need(COLOR.test(desk.accent), 'desk.accent');
  const { reach } = desk;
  need(reach === undefined || (isObject(reach) && isPoint(reach.typing) && reach.typing[0] < reach.typing[1] && Number.isFinite(reach.mouse) && Math.abs(reach.mouse) <= 5000), 'desk.reach');
  check(problems);

  return {
    id: m.id, version: m.version, runtime: m.runtime, name: m.name, role: m.role, tagline: m.tagline, about: m.about, category: m.category,
    model: m.model, picture: m.picture,
    scene: { sky: [...scene.sky], light: scene.light },
    desk: {
      accent: desk.accent,
      colors: Object.fromEntries(names.map((n) => [n, colors[n]])),
      seams: { type: seams.type.map((p) => [...p]), mouse: seams.mouse.map((p) => [...p]) },
      ...(reach && { reach: { typing: [...reach.typing], mouse: reach.mouse } }),
    },
  };
}

// pack.json: which files belong to one version, and what they must be.
export function parsePack(raw, expected = {}) {
  const p = isObject(raw) ? raw : {}, files = isObject(p.files) ? p.files : {}, names = Object.keys(files).sort();
  const problems = [];
  if (!isId(p.id) || (expected.id !== undefined && p.id !== expected.id)) problems.push('pack: id');
  if (!isVersion(p.version) || (expected.version !== undefined && p.version !== expected.version)) problems.push('pack: version');
  if (!isRuntime(p.runtime)) problems.push('pack: runtime');
  if (names.join() !== [...PACK_FILES].sort().join()) problems.push('pack: files');
  else for (const name of names) if (!isFile(files[name], LIMITS.file)) problems.push(`pack: ${name}`);
  check(problems);
  return { id: p.id, version: p.version, runtime: p.runtime, files: Object.fromEntries(PACK_FILES.map((n) => [n, { size: files[n].size, sha256: files[n].sha256 }])) };
}

export const packSize = (pack) => Object.values(pack.files).reduce((sum, { size }) => sum + size, 0);

function parseEntry(raw) {
  const c = isObject(raw) ? raw : {};
  const good = isId(c.id) && isVersion(c.version) && isRuntime(c.runtime) && isText(c.name, 40) && isText(c.role, 60) && isId(c.category)
    && COLOR.test(c.color) && isSize(c.size, LIMITS.file * PACK_FILES.length) && isFile(c.pack, LIMITS.descriptor) && isFile(c.thumb, LIMITS.file);
  if (!good) return null;
  const file = ({ size, sha256 }) => ({ size, sha256 });
  return { id: c.id, version: c.version, runtime: c.runtime, name: c.name, role: c.role, category: c.category, color: c.color, size: c.size, pack: file(c.pack), thumb: file(c.thumb) };
}

// One bad entry is left out and reported; it must not hide the other ninety-nine.
export function parseCatalog(raw) {
  if (!isObject(raw) || raw.schema !== CATALOG_SCHEMA) throw new Error(`catalog: schema ${CATALOG_SCHEMA} expected`);
  if (!Array.isArray(raw.characters) || raw.characters.length > LIMITS.characters) throw new Error('catalog: characters');
  const characters = [], skipped = [], seen = new Set();
  raw.characters.forEach((one, i) => {
    const entry = parseEntry(one);
    if (!entry || seen.has(entry.id)) return skipped.push(typeof one?.id === 'string' ? one.id.slice(0, 40) : `#${i}`);
    seen.add(entry.id);
    characters.push(entry);
  });
  const categories = Object.fromEntries(Object.entries(isObject(raw.categories) ? raw.categories : {}).filter(([id, name]) => isId(id) && isText(name, 40)));
  // `app` is the newest version of the app itself. Without a usable one there is simply no notice.
  return { schema: CATALOG_SCHEMA, app: isVersion(raw.app) ? raw.app : null, categories, characters, skipped };
}

export const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
