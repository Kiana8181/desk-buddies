// The browser "adapter": turns page events into the engine's small vocabulary.
// Privacy: which key was pressed is dropped right here.
export function connectBrowser(player) {
  addEventListener('keydown', (e) => { if (!e.repeat) player.send({ type: 'keyDown' }); });
  addEventListener('keyup', () => player.send({ type: 'keyUp' }));
  addEventListener('pointermove', (e) => player.send({
    type: 'pointerMove', x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1,
  }));
  addEventListener('pointerdown', () => player.send({ type: 'buttonDown' }));
  addEventListener('pointerup', () => player.send({ type: 'buttonUp' }));
  addEventListener('pointercancel', () => player.send({ type: 'release' })); // a touch became a scroll
  addEventListener('blur', () => player.send({ type: 'release' }));
}
