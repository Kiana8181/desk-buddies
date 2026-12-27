// Windows and Linux (X11): a global hook.
// PRIVACY: the key code never leaves this file. It is only used to ignore
// auto-repeat, and is forgotten when the key is released.
export function createHook(hook) {
  return function startInput(send) {
    const held = new Set();
    const listeners = {
      keydown({ keycode }) {
        if (held.has(keycode)) return;
        held.add(keycode);
        send({ type: 'keyDown' });
      },
      keyup({ keycode }) { if (held.delete(keycode)) send({ type: 'keyUp' }); },
      mousedown() { send({ type: 'buttonDown' }); },
      mouseup() { send({ type: 'buttonUp' }); },
    };
    const forget = () => {
      for (const [name, listener] of Object.entries(listeners)) hook.off(name, listener);
      held.clear();
    };
    for (const [name, listener] of Object.entries(listeners)) hook.on(name, listener);
    try { hook.start(); }
    catch (error) { forget(); throw error; }
    let running = true;
    return () => {
      if (!running) return;
      running = false;
      forget(); // the hook object lives on, so listeners left on it would answer twice after the next start
      hook.stop();
    };
  };
}
