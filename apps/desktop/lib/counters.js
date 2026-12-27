// Turns "how many keys were pressed so far?" into press and release events.
// It never sees which key it was, because the number is all there is to see.
const PRESS_MS = 110; // a counter has no "released" moment, so each tap lasts this long

export function createCounterWatcher(read, send) {
  let previous = read();
  let releaseAt = 0; // 0 means the paw is up

  return function poll(now) {
    const current = read(), before = previous;
    if (current.keys !== previous.keys) {
      if (releaseAt) send({ type: 'keyUp' }); // lift first, so quick typing shows separate taps
      send({ type: 'keyDown' });
      releaseAt = now + PRESS_MS;
    } else if (releaseAt && now >= releaseAt) {
      send({ type: 'keyUp' });
      releaseAt = 0;
    }
    if (current.button !== previous.button) send({ type: current.button ? 'buttonDown' : 'buttonUp' });
    previous = current;
    return current.keys !== before.keys || current.button !== before.button || releaseAt > 0; // is something going on?
  };
}

// Asks 30 times a second while somebody types, and 10 times when the keyboard has been quiet for a while.
const QUICK_MS = 33, SLOW_MS = 100, SETTLED_MS = 3000;

export function watchCounters(read, send, now = () => performance.now()) {
  const poll = createCounterWatcher(read, send);
  let busyAt = now(), timer;
  const look = () => {
    const at = now();
    if (poll(at)) busyAt = at;
    timer = setTimeout(look, at - busyAt > SETTLED_MS ? SLOW_MS : QUICK_MS);
  };
  timer = setTimeout(look, QUICK_MS);
  return () => clearTimeout(timer);
}
