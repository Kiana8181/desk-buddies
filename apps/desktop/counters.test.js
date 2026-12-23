import test from 'node:test';
import assert from 'node:assert/strict';
import { createCounterWatcher } from './counters.js';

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
