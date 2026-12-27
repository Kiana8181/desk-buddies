// One clock for the whole character. While something happens it draws with the screen. When it is quiet it
// sleeps on a timer in between, so the computer is not woken 60 times a second just to skip a picture.
const SHORTEST_FRAME_MS = 12; // on a 120 Hz screen every second picture is enough

// draw(now) paints. delay(now) says how long nothing will happen: 0 means "keep up with the screen".
export function createLoop({ draw, delay }) {
  let frame = 0, timer = 0, last = -Infinity, running = false;

  const paint = (now) => {
    frame = 0;
    if (now - last >= SHORTEST_FRAME_MS) { last = now; draw(now); }
    if (running) next(now);
  };
  const ask = () => { frame ||= requestAnimationFrame(paint); };
  const next = (now) => {
    const rest = delay(now);
    if (rest) timer = setTimeout(() => { timer = 0; ask(); }, rest);
    else ask();
  };
  const cancel = () => { cancelAnimationFrame(frame); clearTimeout(timer); frame = timer = 0; };

  return {
    start() { if (!running) { running = true; ask(); } },
    stop() { running = false; cancel(); },
    // Something happened: do not finish the nap, show it in the very next picture.
    wake() { if (timer) { clearTimeout(timer); timer = 0; ask(); } },
  };
}
