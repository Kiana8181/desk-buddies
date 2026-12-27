// Follows the cursor. Its position needs no permission on any system.
const QUICK_MS = 33, SLOW_MS = 100, SETTLED_MS = 3000;

export function createPointer({ screen, send, now = () => performance.now() }) {
  let timer = null, previous = null, movedAt = 0;

  function look() {
    const point = screen.getCursorScreenPoint(), at = now();
    if (previous && point.x === previous.x && point.y === previous.y) {
      // A cursor that rests is looked at less often; the first move brings the quick pace back.
      timer = setTimeout(look, at - movedAt > SETTLED_MS ? SLOW_MS : QUICK_MS);
      return;
    }
    previous = point; movedAt = at;
    timer = setTimeout(look, QUICK_MS);
    const { bounds } = screen.getDisplayNearestPoint(point);
    send({
      type: 'pointerMove',
      x: ((point.x - bounds.x) / bounds.width) * 2 - 1,
      y: ((point.y - bounds.y) / bounds.height) * 2 - 1,
    });
  }

  return {
    start() { if (!timer) { previous = null; look(); } },
    stop() { clearTimeout(timer); timer = null; },
    running: () => Boolean(timer),
  };
}
