import test from 'node:test';
import assert from 'node:assert/strict';
import { createGesture, findStops, nextStop } from './steps.js';

test('every section top is a stop, and the page end is one too', () => {
  assert.deepEqual(findStops([{ top: 0, height: 800 }, { top: 800, height: 800 }, { top: 1600, height: 712 }], 800, 1600), [0, 800, 1600]);
});

test('a tall section is walked through without skipping any of it', () => {
  const stops = findStops([{ top: 0, height: 800 }, { top: 800, height: 2500 }, { top: 3300, height: 800 }], 800, 3300);
  for (let i = 1; i < stops.length; i++) assert.ok(stops[i] - stops[i - 1] <= 800, String(stops));
  assert.ok(stops.includes(2500)); // its lower edge
});

test('next and previous, also from a place between two stops', () => {
  const stops = [0, 800, 1600];
  assert.equal(nextStop(stops, 0, 1), 800);
  assert.equal(nextStop(stops, 1000, -1), 800);
  assert.equal(nextStop(stops, 1600, 1), undefined);
});

test('one trackpad swipe with its long tail is one step', () => {
  const push = createGesture();
  let steps = 0, time = 0;
  for (const d of [1, 4, 12, 30, 55, 60]) steps += push(d, time += 16);
  for (let d = 58; d > 0.5; d *= 0.95) steps += push(d, time += 16);
  assert.equal(steps, 1);
  assert.equal(push(4, time += 16) + push(20, time += 16), 1, 'a new swipe during the tail counts');
  assert.equal(push(-15, time += 16), -1, 'so does turning back');
});

test('every notch of a mouse wheel counts, a trembling finger does not', () => {
  const push = createGesture();
  assert.equal(push(100, 0, true) + push(100, 60, true), 2);
  assert.equal(createGesture()(2, 0), 0);
});
