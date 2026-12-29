// The body: an Iki model that acts on the engine's state.
// `buddy.inspect()` tells us that state; the desk and hands are drawn by desk.js.
import { IkiPlayer, IkiMotion, landParts } from './vendor/iki-engine.js';
import { loadIkiModel } from './vendor/iki-format.js';

// Tells where a point of the clothes is right now, so drawn arms can stay sewn to it.
// The body bends by a fixed amount per parameter, so we measure that once and only add it up each frame.
function followBody(model, player, air) {
  const land = (values) => landParts(model, values, ['body']).get('body');
  const rest = land({}), W = model.canvas.width, H = model.canvas.height;
  const moves = model.parameters.map(({ id, min, max }) => ({ id, min, max, low: land({ [id]: min }), high: land({ [id]: max }) }))
    .filter(({ low, high }) => rest.some((v, i) => Math.abs(low[i] - v) > 0.01 || Math.abs(high[i] - v) > 0.01));
  return ([x, y]) => { // canvas pixels, y down
    const mx = (x - W / 2) * air, my = (H / 2 - y) * air;
    let near = 0, best = Infinity;
    for (let i = 0; i < rest.length; i += 2) { const d = (rest[i] - mx) ** 2 + (rest[i + 1] - my) ** 2; if (d < best) { best = d; near = i; } }
    return () => {
      let dx = 0, dy = 0;
      for (const { id, min, max, low, high } of moves) {
        const v = player.getParameter(id), [to, part] = v < 0 ? [low, v / min] : [high, max ? v / max : 0];
        if (!v) continue;
        dx += (to[near] - rest[near]) * part; dy += (to[near + 1] - rest[near + 1]) * part;
      }
      return [x + dx / air, y - dy / air];
    };
  };
}

export async function createIkiBody(canvas, url, buddy, { air = 1, calm = false } = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Model not found: ${url}`);
  const model = loadIkiModel(await response.text());
  const player = new IkiPlayer(canvas);
  // Shrunk to less than half, the artwork loses lines and turns jagged, or blurry on a Windows screen at 125 %.
  // So a small character is drawn twice as large, and the browser makes four dots into one.
  const onScreen = player.bufferSize.bind(player);
  player.bufferSize = () => {
    const { width, height } = onScreen(), more = width * 2 <= model.canvas.width ? 2 : 1;
    return { width: width * more, height: height * more };
  };
  const loaded = await player.load(model);
  if (loaded.failedTextures.length) { player.destroy(); throw new Error(`Textures failed: ${loaded.failedTextures}`); }
  // A little air around the model, so a raised head is not cut off by the canvas edge.
  player.setView({ x: 0, y: 0, width: model.canvas.width * air, height: model.canvas.height * air });
  const motion = new IkiMotion(model, (id) => player.getParameter(id), (id, v) => player.setParameter(id, v));

  let mood = 'calm', sleep = 0, tap = 0, last = performance.now();

  const add = (id, amount) => player.setParameter(id, player.getParameter(id) + amount); // only ids the idle rewrites every frame
  const draw = (now) => {
    const s = buddy.inspect();
    const dt = Math.min((now - last) / 1000, 0.15);
    last = now;
    if (s.mood !== mood) {
      mood = s.mood;
      if (mood === 'happy') motion.playExpression('laugh'); else motion.stopExpression();
    }
    const ease = (from, to, speed) => from + (to - from) * (1 - Math.exp(-speed * dt));
    sleep = ease(sleep, mood === 'sleepy' ? 1 : 0, 3);
    tap = ease(tap, s.heldKeys > 0 ? 1 : 0, 25);
    motion.setGazeTarget(s.pointer.x * (1 - sleep), -s.pointer.y * (1 - sleep));
    motion.update(now);
    if (calm) for (const id of ['ParamBreath', 'ParamAmbientSway', 'ParamAngleZ']) player.setParameter(id, 0); // reduced motion: react, but don't sway
    add('ParamAngleY', -7 * tap - 14 * sleep);
    add('ParamAngleZ', 9 * sleep);
    for (const id of ['ParamEyeLOpen', 'ParamEyeROpen']) player.setParameter(id, player.getParameter(id) * (1 - sleep));
    player.renderFrame();
  };
  return {
    draw,
    follow: followBody(model, player, air),
    destroy() {
      player.destroy();
      // A browser keeps only a few of these alive, so give this one back now and not whenever memory is tidied.
      player.gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
