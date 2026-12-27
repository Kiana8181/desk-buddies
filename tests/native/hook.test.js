// The real global hook against a real X server. Kept away from the build and from the unit tests, because loading
// the hook without a display ends the whole process. Run it inside a desktop session, or:
//   xvfb-run node --test tests/native/hook.test.js      (needs xdotool)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createInput } from '../../apps/desktop/lib/input.js';

const possible = process.platform === 'linux' && Boolean(process.env.DISPLAY);
const xdo = (...args) => execFileSync('xdotool', args);
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

test('real keys and clicks arrive once, also after turning the reactions off and on many times', { skip: !possible && 'needs Linux with an X display' }, async () => {
  let events = [];
  const input = createInput({ load: () => import('../../apps/desktop/lib/input-native.js'), send: (e) => events.push(e.type), onError: (e) => { throw e; } });
  for (let i = 0; i < 5; i++) { await input.start(); await pause(100); await input.stop(); await pause(100); }
  await input.start(); await pause(500);
  events = [];
  xdo('key', 'a'); xdo('key', 'b'); xdo('click', '1');
  await pause(700);
  assert.deepEqual(events, ['keyDown', 'keyUp', 'keyDown', 'keyUp', 'buttonDown', 'buttonUp']);
  await input.stop(); await pause(200);
  events = [];
  xdo('key', 'c');
  await pause(300);
  assert.deepEqual(events, [], 'nothing is heard while the reactions are off');
});
