import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, reduce, tick, moodOf, SLEEP_AFTER_MS, restBetweenFrames } from './state.js';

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
  assert.equal(s.buttonDown, true);
  s = reduce(s, { type: 'release' }, 0);
  assert.equal(s.heldKeys, 0);
  assert.equal(s.buttonDown, false);
  assert.equal(reduce(reduce(s, { type: 'buttonDown' }, 0), { type: 'buttonUp' }, 0).buttonDown, false);
});

test('pointer position is limited to -1..1', () => {
  const s = reduce(createState(), { type: 'pointerMove', x: 9, y: -9 }, 0);
  assert.deepEqual(s.pointer, { x: 1, y: -1 });
});

test('an unknown event changes nothing', () => {
  const s = createState();
  assert.equal(reduce(s, { type: 'dance' }, 5), s);
});

test('the longer it is quiet, the longer a picture may stay', () => {
  const s = createState(0);
  assert.equal(restBetweenFrames(s, 1000), 0); // the hands are still settling
  assert.equal(restBetweenFrames(s, 5000), 50);
  assert.equal(restBetweenFrames(s, 20_000), 100);
  assert.equal(restBetweenFrames(press(s), 20_000), 0, 'a held key keeps it awake');
});
