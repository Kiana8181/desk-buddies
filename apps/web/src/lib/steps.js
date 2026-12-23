// Stepped scrolling: one turn of the wheel glides to the next or previous section.
// Only for mouse, trackpad and keyboard. Phones do it with CSS scroll snapping (global.css),
// because a finger has to stay in charge of the page it is holding.

// Where the page may rest: the top of every section. A section taller than the window
// gets extra stops on the way down, so nothing in it is ever skipped.
export function findStops(sections, view, end) {
  const stops = [end];
  for (const { top, height } of sections) {
    const extra = Math.max(0, height - view), parts = Math.ceil((extra - 2) / (view * 0.8));
    stops.push(top);
    for (let i = 1; i <= parts; i++) stops.push(top + (extra * i) / parts);
  }
  const sorted = stops.map((y) => Math.round(Math.min(end, Math.max(0, y)))).sort((a, b) => a - b);
  return sorted.filter((y, i) => i === 0 || y - sorted[i - 1] > 2);
}

export const nextStop = (stops, y, direction) =>
  direction > 0 ? stops.find((s) => s > y + 2) : stops.findLast((s) => s < y - 2);

// A trackpad keeps sending wheel events for about a second after the fingers have left.
// One swipe must be one step, so only a new push counts: after a pause, or clearly stronger than a tail that was already fading.
export function createGesture() {
  let last = -Infinity, strength = 0, peak = 0, sum = 0, used = false;
  return (delta, time, notched = false) => { // returns -1, 0 or 1
    const size = Math.abs(delta);
    if (notched || time - last > 150 || (strength < peak * 0.6 && size > strength * 1.6 + 6) || delta * sum < 0) { sum = 0; peak = 0; used = false; }
    last = time; strength = size; peak = Math.max(peak, size); sum += delta;
    if (used || Math.abs(sum) < 10) return 0; // a resting finger moves a pixel or two
    used = true;
    return Math.sign(delta);
  };
}

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const KEYS = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };

export function startSteps(sections, duration = 750) {
  // Touch screens use CSS; people who asked for less motion keep ordinary scrolling.
  const off = matchMedia('(pointer: coarse), (prefers-reduced-motion: reduce)');
  const gesture = createGesture();
  let moving = false;

  const step = (direction) => {
    if (moving) return;
    const from = scrollY, boxes = sections.map((s) => { const b = s.getBoundingClientRect(); return { top: b.top + from, height: b.height }; });
    const to = nextStop(findStops(boxes, innerHeight, document.documentElement.scrollHeight - innerHeight), from, direction);
    if (to === undefined) return;
    moving = true;
    let start;
    requestAnimationFrame(function draw(now) {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      scrollTo({ top: from + (to - from) * ease(t), behavior: 'instant' });
      if (t < 1) requestAnimationFrame(draw); else moving = false;
    });
  };

  addEventListener('wheel', (e) => {
    if (off.matches || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // zooming, or sideways
    e.preventDefault();
    const pixels = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY; // Firefox may count lines
    const notched = e.deltaMode !== 0 || (e.wheelDeltaY !== 0 && e.wheelDeltaY % 120 === 0); // a real wheel has no tail
    // Judge every event, also while moving: the tail has to be recognised when the glide is over.
    const direction = gesture(pixels, e.timeStamp, notched && !moving);
    if (direction) step(direction);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if (off.matches || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === ' ' && e.target.closest?.('button, a')) return; // a space presses a button
    let direction = KEYS[e.key];
    if (e.key === ' ') {
      e.preventDefault();
      if (scrollY < innerHeight / 2) return; // up here a space is part of typing with the buddy
      direction = e.shiftKey ? -1 : 1;
    }
    if (!direction) return;
    e.preventDefault();
    step(direction);
  });
}
