// Windows and Linux (X11): a global hook.
// PRIVACY: the key code never leaves this file. It is only used to ignore
// auto-repeat, and is forgotten when the key is released.
import { uIOhook } from 'uiohook-napi';

export function startInput(send) {
  const held = new Set();
  uIOhook.on('keydown', ({ keycode }) => {
    if (held.has(keycode)) return;
    held.add(keycode);
    send({ type: 'keyDown' });
  });
  uIOhook.on('keyup', ({ keycode }) => { if (held.delete(keycode)) send({ type: 'keyUp' }); });
  uIOhook.on('mousedown', () => send({ type: 'buttonDown' }));
  uIOhook.on('mouseup', () => send({ type: 'buttonUp' }));
  uIOhook.start();
  return () => uIOhook.stop();
}
