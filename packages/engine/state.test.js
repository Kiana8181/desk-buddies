import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, reduce, tick, moodOf, SLEEP_AFTER_MS, canSkipFrame } from './state.js';

const press = (s, now = 0) => reduce(s, { type: 'keyDown' }, now);

test('the paw stays down until every held key is released', () => {
  let s = press(press(createState()));
  s = reduce(s, { type: 'keyUp' }, 0);
  assert.equal(s.heldKeys, 1);
  s = reduce(s, { type: 'keyUp' }, 0);
  s = reduce(s, { type: 'keyUp' }, 0); // a stray extra keyUp
  assert.equal(s.heldKeys, 0);
});

test('fast typing makes the character happy, resting calms it down', () => {
  let s = createState();
  for (let i = 0; i < 10; i++) s = press(s);
  assert.equal(moodOf(s, 0), 'happy');
  assert.equal(moodOf(tick(s, 5), 0), 'calm');
});

test('it falls asleep when idle, but not while a key is held', () => {
  const later = SLEEP_AFTER_MS + 1;
  assert.equal(moodOf(createState(0), later), 'sleepy');
  assert.equal(moodOf(press(createState(0)), later), 'calm');
});

test('losing focus releases keys and buttons', () => {
  let s = reduce(press(createState()), { type: 'buttonDown' }, 0);
  s = reduce(s, { type: 'release' }, 0);
  assert.equal(s.heldKeys, 0);
  assert.equal(s.buttonDown, false);
});

test('pointer position is limited to -1..1', () => {
  const s = reduce(createState(), { type: 'pointerMove', x: 9, y: -9 }, 0);
  assert.deepEqual(s.pointer, { x: 1, y: -1 });
});

test('frames are only skipped while nothing happens', () => {
  const quiet = createState(0);
  assert.equal(canSkipFrame(quiet, 1000, 990), false); // too soon after the last input
  assert.equal(canSkipFrame(quiet, 5000, 4990), true);
  assert.equal(canSkipFrame(quiet, 5000, 4950), false); // time for the next picture
  assert.equal(canSkipFrame({ ...quiet, heldKeys: 1 }, 5000, 4990), false);
});
