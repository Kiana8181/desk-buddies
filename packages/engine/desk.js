// The desk every character shares: a keyboard with real separate keys, a mouse and two hands.
// The character's manifest brings only the clothes' colours and where the sleeves are sewn on.
// It never learns WHICH key you pressed. Each press picks a random key here, just for looks.
import { canSkipFrame, createState, reduce, tick, moodOf } from './state.js';

const INK = '#1d2036';
// The part of the 1100 x 1180 drawing that is shown: x, y, width, height.
export const VIEW = [90, 110, 920, 1062];
const approach = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const keys = [];
[[1010, 6, 200], [1045, 6, 193]].forEach(([y, n, x], row) => { for (let i = 0; i < n; i++) keys.push({ x: x + i * 54 + i * row * 2, y, w: 47 + row * 2, tint: (i + row * 3) % 5 === 4 }); });
keys.push({ x: 186, y: 1080, w: 72, tint: true }, { x: 265, y: 1080, w: 192 }, { x: 464, y: 1080, w: 70, tint: true });
const KEY_H = 25;
// Only keys the arm can reach from above. Further right in the top row it would have to lie flat on the desk.
const reachable = keys.filter((k) => k.x < 330 + (k.y - 990) * 1.7);

// A hand is a palm and separate fingers. Each finger is one line drawn twice, dark then skin, so every finger keeps its own edge.
// Fingers are [from x, y, bend x, y, tip x, y], with (0, 0) where the pointing finger lands.
// Thumbs point to the middle of the body, so the typing hand is drawn mirrored.
const FINGERS = {
  press: [[23, -36, 32, -26, 29, -14], [14, -34, 21, -20, 18, -8], [4, -33, 9, -17, 7, -4], [-8, -34, -6, -16, -3, 2], [-16, -46, -29, -38, -25, -23]],
  mouse: [[-20, -42, -34, -30, -31, -12], [-12, -33, -17, -14, -14, 3], [0, -33, -2, -10, -1, 9], [12, -32, 13, -12, 12, 6], [21, -38, 31, -24, 27, -8]],
};
const line = ([a, b, c, d, e, f]) => `M${a} ${b}Q${c} ${d} ${e} ${f}`;
const hand = (pose, { skin: SKIN, skinInk: SKIN_INK }) => {
  const palm = 'M-15-64 Q-22-46-19-32 Q2-23 24-33 Q26-48 17-64z';
  return `<path d="${palm}" fill="${SKIN}" stroke="${SKIN_INK}" stroke-width="7"/>`
    + FINGERS[pose].map((f) => `<path d="${line(f)}" fill="none" stroke="${SKIN_INK}" stroke-width="16.5"/><path d="${line(f)}" fill="none" stroke="${SKIN}" stroke-width="10"/>`).join('')
    + `<path d="${palm}" fill="${SKIN}"/><path d="M-6-37q2 4 1 7M6-36q2 4 1 7M16-38q2 3 2 6" fill="none" stroke="#e2a595" stroke-width="3"/>`;
};
// Fingers hooked over the desk's far edge. The palm and the arm are under the desk, so they are not drawn at all.
const grip = ({ skin: SKIN, skinInk: SKIN_INK }) => [[-27, 13], [-9, 19], [9, 20], [27, 15]].map(([x, tip]) => `<path d="M${x} -5V${tip}" fill="none" stroke="${SKIN_INK}" stroke-width="23"/><path d="M${x} -5V${tip}" fill="none" stroke="${SKIN}" stroke-width="16"/><path d="M${x - 4} ${tip - 1}q4 4 8 0" fill="none" stroke="#e2a595" stroke-width="2.5"/>`).join('');
// Where the hands work. A narrow character brings desk.reach, so its hands stay in front of its own arms:
// typing: [from, to], the part of the keyboard it uses. mouse: where the mouse stands. Both are x in the drawing.
function handsOf(reach) {
  if (!reach) return { HOME: { x: 288, y: 988 }, MOUSE: { x: 826, y: 1052 }, keys: reachable, aim: (k) => k.x + Math.min(k.w, 60) / 2 };
  const [from, to] = reach.typing, middle = (from + to) / 2;
  const aim = (k) => { const edge = Math.min(k.w, 60) / 2; return Math.max(k.x + edge, Math.min(k.x + k.w - edge, middle)); }; // a wide key is pressed where the arm is
  return { HOME: { x: middle, y: 988 }, MOUSE: { x: reach.mouse, y: 1052 }, keys: keys.filter((k) => aim(k) >= from && aim(k) <= to), aim };
}
const CUT = { type: { open: 96, length: 96, turn: 0.75 }, mouse: { open: 108, length: 112, turn: 0.95 } }; // how wide, how long, how far the sleeve turns

// One arm as SVG paths. The seam moves with the body, the sleeve's opening moves with the hand, and the cloth stretches between them.
// seam: [outer end, middle, inner end], right under the hood's hem. x, y: where the hand is.
const P = (v) => `${v[0].toFixed(1)} ${v[1].toFixed(1)}`;
export function armPaths(name, [outer, middle, inner], x, y) {
  const { open, length, turn: follow } = CUT[name], side = name === 'type' ? 1 : -1;
  const from = { x: (outer[0] + inner[0]) / 2, y: (outer[1] + inner[1]) / 2 - 14 };
  const lean = Math.max(-28, Math.min(28, (from.x - x) * 0.16)), turn = lean * Math.PI / 180; // the hand follows the arm's direction a little
  const wrist = [x + 60 * Math.sin(turn), y - 60 * Math.cos(turn)];
  let dx = wrist[0] - from.x, dy = wrist[1] - from.y; const far = Math.hypot(dx, dy) || 1; dx /= far;
  dx *= follow; dy = Math.sqrt(1 - dx * dx); // cloth hangs: the sleeve turns less than the arm inside it
  const long = Math.max(62, Math.min(length, far + 4)), nx = -dy, ny = dx; // n points across the arm
  const on = (along, across) => [from.x + dx * along + nx * across, from.y + dy * along + ny * across];
  const h1 = on(long, side * open / 2), h2 = on(long, -side * open / 2), high = on(long - open * 0.12, 0);
  const c1 = [outer[0] - side * 8, outer[1] + (h1[1] - outer[1]) * 0.5], c2 = [inner[0] * 0.55 + h2[0] * 0.45, inner[1] + (h2[1] - inner[1]) * 0.35];
  const mix = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t], q0 = mix(inner, c2, 0.3), q1 = mix(c2, h2, 0.3), fold = mix(q0, q1, 0.3); // the inner line starts a little below the seam, like a fold
  const s0 = on(long * 0.6, 0), ax = wrist[0] - s0[0], ay = wrist[1] - s0[1], al = Math.hypot(ax, ay) || 1, ux = -ay / al, uy = ax / al;
  const q = (o, w) => P([o[0] + ux * w, o[1] + uy * w]); // the two sides of the forearm
  return {
    Cloth: `M${P(outer)}Q${P(middle)} ${P(inner)}Q${P(c2)} ${P(h2)}Q${P(high)} ${P(h1)}Q${P(c1)} ${P(outer)}z`,
    Shade: `M${P(fold)}Q${P(q1)} ${P(mix(h2, h1, 0.05))}L${P(mix(h2, h1, 0.27))}Q${P(mix(q1, h1, 0.12))} ${P(fold)}z`,
    Edge: `M${P(outer)}Q${P(c1)} ${P(h1)}M${P(fold)}Q${P(q1)} ${P(h2)}`,
    Mouth: `M${P(h1)}Q${P(high)} ${P(h2)}`,
    Trim: `M${P(on(long - 9, open / 2 - 7))}Q${P(on(long - open * 0.12 - 9, 0))} ${P(on(long - 9, -open / 2 + 7))}`,
    Fore: `M${q(s0, 21)}L${q(wrist, 17)}L${q(wrist, -17)}L${q(s0, -21)}z`,
    hand: `translate(${x} ${y}) rotate(${lean})`,
  };
}

const arm = (n, { lining }, d) => `<path data-p="${n}Fore" d="${d.Fore}" fill="${lining}" stroke="${INK}" stroke-width="6"/>`;
const sleeve = (n, { cloth, fold, lining, trim }, d) => `<path data-p="${n}Cloth" d="${d.Cloth}" fill="${cloth}"/><path data-p="${n}Shade" d="${d.Shade}" fill="${fold}"/><path data-p="${n}Mouth" d="${d.Mouth}" fill="${lining}" stroke="${INK}" stroke-width="6"/><path data-p="${n}Trim" d="${d.Trim}" fill="none" stroke="${trim}" stroke-width="5"/><path data-p="${n}Edge" d="${d.Edge}" fill="none" stroke="${INK}" stroke-width="7"/>`;

// The whole desk at rest, as text. It is complete without JavaScript: createDesk only moves what is already there.
export function deskMarkup({ colors, seams, reach }) {
  const { HOME, MOUSE } = handsOf(reach), pad = MOUSE.x - 6;
  const typing = armPaths('type', seams.type, HOME.x, HOME.y), mouse = armPaths('mouse', seams.mouse, MOUSE.x, MOUSE.y - 6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEW.join(' ')}" aria-hidden="true"><defs>
<linearGradient id="d-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9794f"/><stop offset="1" stop-color="#dfa66f"/></linearGradient>
<radialGradient id="d-glow"><stop offset="0" stop-color="#d8ffd0"/><stop offset="1" stop-color="#8df0a0" stop-opacity="0"/></radialGradient></defs>
<g stroke-linejoin="round" stroke-linecap="round">
<g data-p="zzz" style="display:none" fill="none" stroke="${INK}" stroke-width="22"><path d="M850 300h44l-44 50h44M925 215h62l-62 70h62"/><path d="M850 300h44l-44 50h44M925 215h62l-62 70h62" stroke="#fff" stroke-width="10"/></g>
<path d="M196 962h708q16 0 22 14l66 136q6 14-10 14H118q-16 0-10-14l66-136q6-14 22-14z" fill="url(#d-top)" stroke="${INK}" stroke-width="8"/>
<path d="M107 1120v24q0 20 20 20h846q20 0 20-20v-24q-3 6-11 6H118q-8 0-11-6z" fill="#96593c" stroke="${INK}" stroke-width="8"/>
<path d="M146 1090h24M640 990h40" stroke="#a76b45" stroke-width="4" opacity=".6"/>
<ellipse cx="${pad}" cy="1054" rx="116" ry="52" fill="#4d6a58" stroke="${INK}" stroke-width="7"/><ellipse cx="${pad}" cy="1052" rx="101" ry="41" fill="none" stroke="#7f9a78" stroke-width="3" stroke-dasharray="9 8"/>
<path d="M208 990h304q20 0 23 18l15 92q2 18-16 18H188q-18 0-16-18l14-92q4-18 22-18z" fill="#2f3a55" stroke="${INK}" stroke-width="7"/>
<g data-p="keys">${keys.map((k) => `<rect x="${k.x}" y="${k.y + 4}" width="${k.w}" height="${KEY_H}" rx="11" fill="${k.tint ? '#7d8a47' : '#c9bfae'}"/><rect x="${k.x}" y="${k.y}" width="${k.w}" height="${KEY_H - 1}" rx="11" fill="${k.tint ? '#b3bf74' : '#fbf6ec'}"/>`).join('')}</g>
<g data-p="lit" style="opacity:0"><ellipse data-p="halo" rx="62" ry="38" fill="url(#d-glow)"/><rect data-p="litKey" rx="11" height="${KEY_H}" fill="#7fe894" stroke="#eaffe6" stroke-width="3"/></g>
<g data-p="mouse" transform="translate(${MOUSE.x} ${MOUSE.y})"><path d="M-30 6c0-38 9-50 30-50s30 12 30 50-10 42-30 42-30-4-30-42z" fill="#fbf6ec" stroke="${INK}" stroke-width="6"/><path d="M0 24v23" stroke="${INK}" stroke-width="4"/></g>
<g data-p="grip" transform="translate(${HOME.x} 963)">${grip(colors)}</g>
<g data-p="typing" style="display:none">${arm('type', colors, typing)}<g data-p="typeHand"><g transform="scale(-1 1)">${hand('press', colors)}</g></g>${sleeve('type', colors, typing)}</g>
${arm('mouse', colors, mouse)}<g data-p="mouseHand" transform="${mouse.hand}">${hand('mouse', colors)}</g>${sleeve('mouse', colors, mouse)}
</g></svg>`;
}

// svg: an element made from deskMarkup(). seams: the same ones it was drawn with.
export function createDesk(svg, { seams, reach }) {
  const { HOME, MOUSE, keys: used, aim } = handsOf(reach);
  const p = {}; for (const el of svg.querySelectorAll('[data-p]')) p[el.dataset.p] = el;
  let state = createState(performance.now()), last = performance.now(), frame = 0, key = used[0], glow = 0, press = 0, lastKey = -1e9, away = false;
  const at = { x: HOME.x, y: HOME.y, mx: 0, my: 0 };

  let sewn = Object.fromEntries(Object.entries(seams).map(([n, points]) => [n, points.map((v) => () => v)]));

  const place = (name, x, y) => {
    const { hand: transform, ...paths } = armPaths(name, sewn[name].map((where) => where()), x, y);
    for (const part in paths) p[name + part].setAttribute('d', paths[part]);
    p[name + 'Hand'].setAttribute('transform', transform);
  };
  function draw(now) {
    if (canSkipFrame(state, now, last)) { frame = requestAnimationFrame(draw); return; }
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    state = tick(state, dt);
    const down = state.heldKeys > 0;
    press = down ? 1 : Math.max(0, press - dt / 0.09); // stay long enough to be seen on a quick tap
    const typing = press > 0 || now - lastKey < 900; // stay above the keys between taps, then go back under the desk
    const target = press > 0 ? { x: aim(key), y: key.y + 7 } : typing ? { x: at.x, y: key.y - 12 } : HOME;
    at.x = approach(at.x, target.x, typing ? 40 : 14, dt); at.y = approach(at.y, target.y, typing ? 46 : 14, dt);
    if (typing) away = true; else if (Math.hypot(at.x - HOME.x, at.y - HOME.y) < 7) away = false; // the hand travels back to the edge, then slips under
    p.typing.style.display = away ? '' : 'none'; p.grip.style.display = away ? 'none' : '';
    at.mx = approach(at.mx, state.pointer.x * 40, 18, dt); at.my = approach(at.my, state.pointer.y * 13, 18, dt);
    glow = press > 0 ? 1 : approach(glow, 0, 9, dt);
    p.lit.style.opacity = glow;
    p.mouse.setAttribute('transform', `translate(${MOUSE.x + at.mx} ${MOUSE.y + at.my})`);
    place('type', at.x, at.y);
    place('mouse', MOUSE.x + at.mx, MOUSE.y + at.my - 6 + (state.buttonDown ? 6 : 0));
    p.zzz.style.display = moodOf(state, now) === 'sleepy' ? '' : 'none';
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return {
    send(event) {
      if (event.type === 'keyDown') {
        let next; do next = used[Math.floor(Math.random() * used.length)]; while (next === key);
        key = next; lastKey = performance.now();
        p.litKey.setAttribute('x', key.x); p.litKey.setAttribute('y', key.y); p.litKey.setAttribute('width', key.w);
        p.halo.setAttribute('transform', `translate(${key.x + key.w / 2} ${key.y + 13})`);
      }
      state = reduce(state, event, performance.now());
    },
    sew(follow) { sewn = Object.fromEntries(Object.entries(seams).map(([n, points]) => [n, points.map(follow)])); },
    inspect: () => ({ ...state, mood: moodOf(state, performance.now()) }),
    destroy: () => cancelAnimationFrame(frame),
  };
}
