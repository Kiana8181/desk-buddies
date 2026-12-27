// A browser's clock that only moves when a test says so.
export function fakeClock(t) {
  let now = 0, count = 0;
  const frames = new Map(), timers = new Map(), saved = {};
  const fakes = {
    requestAnimationFrame: (f) => { frames.set(++count, f); return count; },
    cancelAnimationFrame: (id) => frames.delete(id),
    setTimeout: (f, ms) => { timers.set(++count, { f, at: now + ms }); return count; },
    clearTimeout: (id) => timers.delete(id),
  };
  for (const [name, fake] of Object.entries(fakes)) { saved[name] = globalThis[name]; globalThis[name] = fake; }
  t.after(() => { for (const [name, real] of Object.entries(saved)) { if (real) globalThis[name] = real; else delete globalThis[name]; } });
  t.mock.method(performance, 'now', () => now);
  return {
    frames, timers,
    // One refresh of the screen, ms later.
    step(ms = 16) {
      now += ms;
      for (const [id, { f, at }] of [...timers]) if (at <= now) { timers.delete(id); f(); }
      const due = [...frames.values()]; frames.clear();
      for (const f of due) f(now);
    },
    waiting: () => frames.size + timers.size,
  };
}
