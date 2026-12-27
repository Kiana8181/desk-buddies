// The browser "adapter": turns page events into the engine's small vocabulary.
// Privacy: which key was pressed is dropped right here.
// signal: an AbortSignal that takes all the listeners away again.
export function connectBrowser(player, { signal } = {}) {
  const on = (type, handler) => addEventListener(type, handler, { signal });
  on('keydown', (e) => { if (!e.repeat) player.send({ type: 'keyDown' }); });
  on('keyup', () => player.send({ type: 'keyUp' }));
  on('pointermove', (e) => player.send({
    type: 'pointerMove', x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1,
  }));
  on('pointerdown', () => player.send({ type: 'buttonDown' }));
  on('pointerup', () => player.send({ type: 'buttonUp' }));
  on('pointercancel', () => player.send({ type: 'release' })); // a touch became a scroll
  on('blur', () => player.send({ type: 'release' }));
}
