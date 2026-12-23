// Turns "how many keys were pressed so far?" into press and release events.
// It never sees which key it was, because the number is all there is to see.
const PRESS_MS = 110; // a counter has no "released" moment, so each tap lasts this long

export function createCounterWatcher(read, send) {
  let previous = read();
  let releaseAt = 0; // 0 means the paw is up

  return function poll(now) {
    const current = read();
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
  };
}
