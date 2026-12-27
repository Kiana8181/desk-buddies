// The list in the library window: what the catalog offers together with what is on this computer.
import { RUNTIME, compareVersions } from '../../../packages/catalog/format.js';

export function statusOf({ job, installed, active, runtime }, own = RUNTIME) {
  if (job?.state === 'downloading') return 'downloading';
  if (active) return 'active';
  if (installed) return 'installed';
  if (runtime > own) return 'incompatible';
  return job?.state === 'failed' ? 'failed' : 'available';
}

export function buildRoster({ catalog, categories, installed, job, active, runtime = RUNTIME }) {
  const mine = new Map(installed.map((c) => [c.id, c])), offered = new Map(catalog.map((c) => [c.id, c]));
  return [...new Set([...offered.keys(), ...mine.keys()])].map((id) => {
    const here = mine.get(id), there = offered.get(id), one = here ?? there, work = job(id);
    const update = Boolean(here && there && there.runtime <= runtime && compareVersions(there.version, here.version) > 0);
    return {
      id, name: one.name, role: one.role, category: categories[one.category] ?? '', color: here ? here.scene.sky[2] : there.color,
      version: one.version, size: one.size, installed: Boolean(here), active: id === active, update, updateSize: update ? there.size : 0,
      status: statusOf({ job: work, installed: here, active: id === active, runtime: one.runtime }, runtime),
      progress: work?.state === 'downloading' ? Math.min(1, work.received / work.total) : 0,
      problem: work?.state === 'failed' ? work.message : '',
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
