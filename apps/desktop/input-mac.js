// macOS: read the system's own event counters. No Accessibility permission needed.
import koffi from 'koffi'; // lets JavaScript call functions of a system library
import { createCounterWatcher } from './counters.js';

const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
const countEvents = cg.func('uint32_t CGEventSourceCounterForEventType(int32_t, uint32_t)');
const isButtonDown = cg.func('bool CGEventSourceButtonState(int32_t, uint32_t)');
const SESSION = 0, KEY_DOWN = 10, LEFT_BUTTON = 0; // constants from Apple's CGEventTypes.h

export function startInput(send) {
  const poll = createCounterWatcher(
    () => ({ keys: countEvents(SESSION, KEY_DOWN), button: isButtonDown(SESSION, LEFT_BUTTON) }),
    send,
  );
  const timer = setInterval(() => poll(performance.now()), 33);
  return () => clearInterval(timer);
}
