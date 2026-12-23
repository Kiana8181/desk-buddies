// The "body": reads the state ~60 times a second and moves the SVG parts.
import { createState, reduce, tick, moodOf } from '../../packages/engine/state.js';
import { armPath } from './pose.js';

// Move part of the way to the target each frame. Using dt keeps the speed equal
// on 60 Hz and 144 Hz screens.
const approach = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));

export function createPlayer(svg, rig, { calm = false } = {}) { // calm: no idle breathing, for reduced motion
  const parts = {};
  for (const el of svg.querySelectorAll('[data-part]')) parts[el.dataset.part] = el;

  let state = createState(performance.now());
  let last = performance.now();
  let frame = 0;
  // What is on screen now. It chases the targets computed from the state.
  const shown = { typeX: rig.typingPaw.x, typeY: rig.typingPaw.y, mouseX: 0, mouseY: 0, lookX: 0, lookY: 0, bloom: 0 };

  const move = (name, x, y) => parts[name].setAttribute('transform', `translate(${x} ${y})`);
  const show = (name, visible) => { parts[name].style.display = visible ? '' : 'none'; };

  // An arm is one curve from a fixed shoulder to a moving paw, drawn twice:
  // a thick dark stroke (outline) with a thinner fur stroke on top.
  function drawArm(name, shoulder, x, y) {
    const d = armPath(shoulder, x, y);
    parts[`${name}Outline`].setAttribute('d', d);
    parts[`${name}Fur`].setAttribute('d', d);
    const hand = name.replace('Arm', 'Hand'); // optional
    if (parts[hand]) move(hand, x, y);
  }

  function draw(now) {
    const dt = Math.min((now - last) / 1000, 0.1); // a background tab can pause for minutes
    last = now;
    state = tick(state, dt);

    const { typingPaw: paw, mousePaw, look } = rig;
    const pressed = state.heldKeys > 0;
    const slotX = paw.x + (state.tapSlot ? paw.spread : -paw.spread);
    shown.typeX = approach(shown.typeX, pressed ? slotX : paw.x, 30, dt);
    shown.typeY = approach(shown.typeY, paw.y + (pressed ? paw.press : 0), 40, dt);
    shown.mouseX = approach(shown.mouseX, state.pointer.x * mousePaw.rangeX, 18, dt);
    shown.mouseY = approach(shown.mouseY, state.pointer.y * mousePaw.rangeY, 18, dt);
    shown.lookX = approach(shown.lookX, state.pointer.x * look.x, 14, dt);
    shown.lookY = approach(shown.lookY, state.pointer.y * look.y, 14, dt);
    shown.bloom = approach(shown.bloom, state.energy, 6, dt);

    drawArm('typingArm', paw.shoulder, shown.typeX, shown.typeY);
    const dip = state.buttonDown ? mousePaw.click : 0;
    drawArm('mouseArm', mousePaw.shoulder, mousePaw.x + shown.mouseX, mousePaw.y + shown.mouseY + dip);
    move('mouse', shown.mouseX, shown.mouseY);
    move('pupils', shown.lookX, shown.lookY);
    parts.keyGlow.style.opacity = pressed ? 1 : 0;
    parts.keyGlow.setAttribute('transform', `translate(${slotX} 0)`);
    parts.flower.setAttribute('transform', `translate(${rig.flower.x} ${rig.flower.y}) scale(${shown.bloom})`);

    const mood = moodOf(state, now);
    const blinking = mood === 'calm' && now % 4200 < 130;
    show('eyesHappy', mood === 'happy');
    show('eyesClosed', mood === 'sleepy' || blinking);
    show('eyesOpen', mood === 'calm' && !blinking);
    show('zzz', mood === 'sleepy');
    const breath = calm ? 0 : Math.sin(now / (mood === 'sleepy' ? 900 : 500)) * 1.6;
    move('head', 0, breath + (mood === 'sleepy' ? 7 : 0));

    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);

  return {
    send(event) { state = reduce(state, event, performance.now()); },
    inspect: () => ({ ...state, mood: moodOf(state, performance.now()) }),
    destroy: () => cancelAnimationFrame(frame),
  };
}
