import test from 'node:test';
import assert from 'node:assert/strict';
import { createLoop } from './loop.js';
import { fakeClock } from '../../tests/help/clock.js';

test('busy: a picture with every refresh, but never more than about 80 a second', (t) => {
  const clock = fakeClock(t);
  let drawn = 0;
  createLoop({ draw: () => drawn++, delay: () => 0 }).start();
  for (let i = 0; i < 10; i++) clock.step(16);
  assert.equal(drawn, 10);
  for (let i = 0; i < 10; i++) clock.step(8); // a 120 Hz screen
  assert.equal(drawn, 15);
});

test('quiet: it sleeps on a timer, and wake() shows the next picture at once', (t) => {
  const clock = fakeClock(t);
  let drawn = 0;
  const loop = createLoop({ draw: () => drawn++, delay: () => 100 });
  loop.start(); loop.start();
  clock.step();
  assert.deepEqual([drawn, clock.frames.size, clock.timers.size], [1, 0, 1]);
  loop.wake();
  assert.deepEqual([clock.frames.size, clock.timers.size], [1, 0]);
  loop.wake(); // already on its way
  clock.step();
  assert.equal(drawn, 2);
  clock.step(50); assert.equal(drawn, 2);
  clock.step(50); assert.equal(drawn, 3);
});

test('stopped: nothing is scheduled and waking does nothing', (t) => {
  const clock = fakeClock(t);
  const loop = createLoop({ draw() { loop.stop(); }, delay: () => 0 });
  loop.start();
  clock.step();
  assert.equal(clock.waiting(), 0);
  loop.wake();
  assert.equal(clock.waiting(), 0);
});
