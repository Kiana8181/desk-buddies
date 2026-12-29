import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createInput } from './input.js';
import { createHook } from './input-hook.js';
import { tick } from '../../../tests/help/pack.js';

// Behaves like uiohook-napi: one object for the whole life of the app.
function fakeHook() {
  const hook = new EventEmitter();
  Object.assign(hook, { starts: 0, stops: 0, start() { hook.starts++; }, stop() { hook.stops++; } });
  return hook;
}
function setup(load) {
  const hook = fakeHook(), heard = [], errors = [];
  const input = createInput({ load: load ?? (async () => ({ startInput: createHook(hook) })), send: (e) => heard.push(e.type), onError: (e) => errors.push(e.message) });
  return { hook, heard, errors, input };
}

test('turning reactions off and on many times still gives one reaction per event', async () => {
  const { hook, heard, input } = setup();
  for (let i = 0; i < 10; i++) { await input.start(); await input.stop(); }
  await input.start();
  heard.length = 0;
  hook.emit('keydown', { keycode: 30 }); hook.emit('keyup', { keycode: 30 });
  hook.emit('mousedown', {}); hook.emit('mouseup', {});
  assert.deepEqual(heard, ['keyDown', 'keyUp', 'buttonDown', 'buttonUp']);
  assert.deepEqual([hook.starts, hook.stops], [11, 10]);
  for (const name of ['keydown', 'keyup', 'mousedown', 'mouseup']) assert.equal(hook.listenerCount(name), 1);
  await input.stop();
  assert.deepEqual(hook.eventNames(), []);
  assert.equal(input.running(), false);
});

test('starting twice is starting once', async () => {
  const { hook, input } = setup();
  await Promise.all([input.start(), input.start()]);
  await input.start();
  assert.equal(hook.starts, 1);
  assert.equal(input.running(), true);
  await input.stop(); await input.stop();
  assert.equal(hook.stops, 1);
});

test('a key held while switching off is forgotten', async () => {
  const { hook, heard, input } = setup();
  await input.start();
  hook.emit('keydown', { keycode: 30 });
  hook.emit('keydown', { keycode: 30 }); // auto-repeat
  await input.stop();
  assert.deepEqual(heard, ['keyDown', 'release']);
  await input.start();
  hook.emit('keyup', { keycode: 30 }); // belongs to the time before
  hook.emit('keydown', { keycode: 30 });
  assert.deepEqual(heard, ['keyDown', 'release', 'keyDown']);
});

test('the last wish counts, also while the hook is still loading', async () => {
  let loaded;
  const hook = fakeHook(), { input } = setup(() => new Promise((done) => { loaded = () => done({ startInput: createHook(hook) }); }));
  const first = input.start();
  input.stop();
  loaded(); await first;
  assert.deepEqual([hook.starts, input.running()], [0, false]);
  input.start(); input.stop(); const last = input.start();
  loaded(); await last;
  assert.deepEqual([hook.starts, input.running()], [1, true]);
});

test('the last wish counts at every moment, also just as the one before is done', async () => {
  for (let steps = 0; steps < 12; steps++) for (const last of [true, false]) {
    const { input } = setup();
    if (last) await input.start();
    if (last) input.stop(); else input.start();
    for (let i = 0; i < steps; i++) await null;
    await (last ? input.start() : input.stop());
    await tick();
    assert.equal(input.running(), last, `${last ? 'on' : 'off'} after ${steps} steps`);
  }
});

test('a hook that cannot start or stop is reported and leaves nothing behind', async () => {
  const hook = fakeHook();
  hook.start = () => { throw new Error('no display'); };
  const { input, errors } = setup(async () => ({ startInput: createHook(hook) }));
  await input.start();
  assert.deepEqual([errors, hook.eventNames(), input.running()], [['no display'], [], false]);
  hook.start = () => {}; hook.stop = () => { throw new Error('stuck'); };
  await input.start(); await input.stop(); await tick();
  assert.deepEqual([errors.at(-1), input.running()], ['stuck', false]);
});

test('stopping the hook twice stops it once', () => {
  const hook = fakeHook(), stop = createHook(hook)(() => {});
  stop(); stop();
  assert.equal(hook.stops, 1);
  createInput({ load: async () => { throw new Error('x'); }, send() {} }).start(); // without onError nothing blows up
});
