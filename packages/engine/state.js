// The "brain": pure functions, no DOM, no Electron. Same input -> same output,
// which is why state.test.js can check it without opening a browser.

export const SLEEP_AFTER_MS = 8000;
export const HAPPY_ABOVE = 0.6;
const SETTLED_AFTER_MS = 1500; // the hands need about this long to come to rest
const ENERGY_PER_KEY = 0.08;
const ENERGY_LOSS_PER_SECOND = 0.12;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

export function createState(now = 0) {
  return {
    heldKeys: 0,          // how many keys are down (never WHICH keys)
    tapSlot: 0,           // which spot of the keyboard the paw hits: 0 or 1
    pointer: { x: 0, y: 0 }, // -1..1 on both axes, so screen size is irrelevant
    buttonDown: false,
    energy: 0,            // 0..1, grows while typing, fades when you stop
    lastActivity: now,
  };
}

// (old state, event) -> new state
export function reduce(state, event, now) {
  const active = { ...state, lastActivity: now };
  switch (event.type) {
    case 'keyDown':
      return {
        ...active,
        heldKeys: state.heldKeys + 1,
        tapSlot: 1 - state.tapSlot,
        energy: clamp(state.energy + ENERGY_PER_KEY, 0, 1),
      };
    case 'keyUp':
      return { ...active, heldKeys: Math.max(0, state.heldKeys - 1) };
    case 'pointerMove':
      return { ...active, pointer: { x: clamp(event.x, -1, 1), y: clamp(event.y, -1, 1) } };
    case 'buttonDown':
      return { ...active, buttonDown: true };
    case 'buttonUp':
      return { ...active, buttonDown: false };
    case 'release': // focus was lost, so the matching "up" events will never arrive
      return { ...state, heldKeys: 0, buttonDown: false };
    default:
      return state;
  }
}

// Time passing also changes the state. dt is in seconds.
export function tick(state, dt) {
  return { ...state, energy: clamp(state.energy - ENERGY_LOSS_PER_SECOND * dt, 0, 1) };
}

// How long the picture may stay as it is, in milliseconds. 0 means "draw with every refresh of the screen".
// Slow breathing looks the same at 20 pictures a second, and in deep sleep 10 are enough.
export function restBetweenFrames(state, now) {
  const quiet = now - state.lastActivity;
  if (state.heldKeys > 0 || quiet <= SETTLED_AFTER_MS) return 0;
  return quiet > SLEEP_AFTER_MS + SETTLED_AFTER_MS ? 100 : 50;
}

export function moodOf(state, now) {
  if (state.heldKeys === 0 && now - state.lastActivity > SLEEP_AFTER_MS) return 'sleepy';
  return state.energy > HAPPY_ABOVE ? 'happy' : 'calm';
}
