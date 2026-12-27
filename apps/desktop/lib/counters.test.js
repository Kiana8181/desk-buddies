import test from 'node:test';
import assert from 'node:assert/strict';
import { createCounterWatcher, watchCounters } from './counters.js';
import { fakeClock } from '../../../tests/help/clock.js';

function setup() {
  const system = { keys: 500, button: false }; // the counter starts at login, not at zero
  const events = [];
  const poll = createCounterWatcher(() => ({ ...system }), (e) => events.push(e.type));
  return { system, events, poll };
}

test('keys pressed before the app started are ignored', () => {
  const { events, poll } = setup();
  poll(0);
  assert.deepEqual(events, []);
});

test('one key press becomes one tap', () => {
  const { system, events, poll } = setup();
  system.keys++;
  poll(33); poll(66);
  assert.deepEqual(events, ['keyDown']);
  poll(200); poll(233);
  assert.deepEqual(events, ['keyDown', 'keyUp']);
});

test('fast typing gives separate, balanced taps', () => {
  const { system, events, poll } = setup();
  system.keys++; poll(33);
  system.keys++; poll(66);
  poll(300);
  assert.deepEqual(events, ['keyDown', 'keyUp', 'keyDown', 'keyUp']);
});

test('the mouse button follows its real state', () => {
  const { system, events, poll } = setup();
  system.button = true; poll(33); poll(66);
  system.button = false; poll(99);
  assert.deepEqual(events, ['buttonDown', 'buttonUp']);
});

test('it asks quickly while somebody types, less often in a quiet time, and never after stopping', (t) => {
  const clock = fakeClock(t), system = { keys: 0, button: false }, heard = [];
  let asked = 0;
  const stop = watchCounters(() => { asked++; return { ...system }; }, (e) => heard.push(e.type));
  const during = (ms) => { const before = asked; for (let i = 0; i < ms; i++) clock.step(1); return asked - before; };
  assert.ok(during(1000) >= 28);
  during(3000);
  assert.ok(during(1000) <= 11);
  system.keys++;
  during(100);
  assert.deepEqual(heard, ['keyDown'], 'noticed within a tenth of a second');
  assert.ok(during(1000) >= 28);
  stop();
  assert.equal(during(500), 0);
});
