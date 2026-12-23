// Repairs what the cut had to guess: the paint hidden behind other layers.
// The drawing at rest stays the same; only hidden paint, and the outline the cut gave to the wrong layer, change.
import sharp from 'sharp';
import { existsSync } from 'node:fs';
const dir = 'my-character/layers/';
const { width: W, height: H } = await sharp(dir + 'face.png').metadata(), N = W * H, S = W / 1100;
const read = async (n) => existsSync(dir + n + '.png') ? await sharp(dir + n + '.png').ensureAlpha().raw().toBuffer() : null;
const write = (n, b) => sharp(b, { raw: { width: W, height: H, channels: 4 } }).png().toFile(dir + n + '.png');
const pic = await sharp('my-character/picture.png').resize(W, H).ensureAlpha().raw().toBuffer();
const names = ['hair_back', 'body', 'face', 'nose', 'eye_L', 'eye_R', 'iris_L', 'iris_R', 'lash_lower_L', 'lash_lower_R', 'lash_L', 'lash_R', 'brow_L', 'brow_R', 'hair_side_L', 'hair_side_R', 'hair_front'];
const L = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await read(n)])));

const inEye = (x, y) => y > 508 && y < 645 && ((x > 326 && x < 492) || (x > 604 && x < 774));
const lum = (b, i) => (b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2]) / 3;
function grow(mask, r) { // widen a mask by r pixels
  const t = new Uint8Array(N), o = new Uint8Array(N);
  for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (mask[y * W + x]) last = x; if (x - last <= r) t[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (mask[y * W + x]) last = x; if (last - x <= r) t[y * W + x] = 1; } }
  for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (t[y * W + x]) last = y; if (y - last <= r) o[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (t[y * W + x]) last = y; if (last - y <= r) o[y * W + x] = 1; } }
  return o;
}
const cover = (list, min = 1) => { const m = new Uint8Array(N); for (const n of list) if (L[n]) for (let i = 0; i < N; i++) if (L[n][i * 4 + 3] >= min) m[i] = 1; return m; };
// A smooth fill: average the good colours at ever coarser sizes, then use the finest size that has an answer.
function fill(buf, holes, good) {
  let w = W, h = H, c = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) if (good[i]) { for (let k = 0; k < 3; k++) c[i * 4 + k] = buf[i * 4 + k]; c[i * 4 + 3] = 1; }
  const levels = [{ w, h, c }];
  while (w > 1 || h > 1) {
    const nw = Math.max(1, (w + 1) >> 1), nh = Math.max(1, (h + 1) >> 1), d = new Float32Array(nw * nh * 4), p = levels.at(-1).c;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, t = ((y >> 1) * nw + (x >> 1)) * 4, a = p[s + 3]; for (let k = 0; k < 3; k++) d[t + k] += p[s + k] * a; d[t + 3] += a; }
    for (let i = 0; i < nw * nh; i++) { const a = d[i * 4 + 3]; if (a) { for (let k = 0; k < 3; k++) d[i * 4 + k] /= a; d[i * 4 + 3] = Math.min(1, a); } }
    levels.push({ w: nw, h: nh, c: d }); w = nw; h = nh;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const { w, h, c } = levels[l], up = levels[l + 1];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = c[i + 3]; if (a >= 1) continue;
      const fx = Math.max(0, x / 2 - 0.25), fy = Math.max(0, y / 2 - 0.25), x0 = Math.min(up.w - 1, fx | 0), y0 = Math.min(up.h - 1, fy | 0), x1 = Math.min(up.w - 1, x0 + 1), y1 = Math.min(up.h - 1, y0 + 1), u = fx - x0, v = fy - y0;
      for (let k = 0; k < 3; k++) { const g = (X, Y) => up.c[(Y * up.w + X) * 4 + k]; const b = (g(x0, y0) * (1 - u) + g(x1, y0) * u) * (1 - v) + (g(x0, y1) * (1 - u) + g(x1, y1) * u) * v; c[i + k] = c[i + k] * a + b * (1 - a); }
      c[i + 3] = 1;
    }
  }
  for (let i = 0; i < N; i++) if (holes[i]) for (let k = 0; k < 3; k++) buf[i * 4 + k] = Math.round(levels[0].c[i * 4 + k]);
}

// 1. The brown line round the jaw and the ears belongs to the face, so it turns with it.
const hairOver = cover(['hair_side_L', 'hair_side_R', 'hair_front'], 128);
const faceNear = grow(cover(['face'], 128), Math.round(8 * S));
const line = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const r = pic[i * 4], g = pic[i * 4 + 1], b = pic[i * 4 + 2], y = Math.floor(i / W) / S;
  if (y > 540 && faceNear[i] && !hairOver[i] && L.face[i * 4 + 3] < 250 && pic[i * 4 + 3] > 60 && r - g > 10 && r - b > 6 && lum(pic, i) < 190) line[i] = 1;
}
for (let i = 0; i < N; i++) if (line[i]) { for (let k = 0; k < 3; k++) L.face[i * 4 + k] = pic[i * 4 + k]; L.face[i * 4 + 3] = pic[i * 4 + 3]; }
const lineWide = grow(line, Math.round(2 * S));

// The lash's outer tip was cut into the lock of hair beside it. Draw the lock's own edge there again, from just above.
for (const [n, x0, x1] of [['hair_side_R', 326, 350], ['hair_side_L', 750, 774]]) for (let y = Math.round(563 * S); y < 586 * S; y++) for (let x = Math.round(x0 * S); x < x1 * S; x++) {
  const i = y * W + x, r = L[n][i * 4], b = L[n][i * 4 + 2]; if (!L[n][i * 4 + 3] || r - b < 10) continue;
  const from = i - W * Math.round((y - 561 * S)); for (let k = 0; k < 4; k++) L[n][i * 4 + k] = L[n][from * 4 + k];
}
const hairEdge = grow(cover(['hair_side_L', 'hair_side_R'], 128), Math.round(5 * S)), scrap = new Uint8Array(N);
// Scraps of hair left on the face go back to the hair, and holes in the skin are closed.
for (let i = 0; i < N; i++) {
  const x = (i % W) / S, y = Math.floor(i / W) / S;
  if (L.face[i * 4 + 3] > 20 && y > 495 && y < 700) {
    const r = pic[i * 4], g = pic[i * 4 + 1], b = pic[i * 4 + 2];
    if (hairEdge[i] && y > 545 && r - b < 24 && lum(pic, i) < 215) scrap[i] = 1;
    if (y > 555 && y < 592 && ((x > 322 && x < 352) || (x > 748 && x < 778)) && lum(L.face, i) < 185) scrap[i] = 1; // the lash's tip, left on the skin
    if (r - b < 14 && lum(pic, i) < 190 && !inEye(x, y)) {
      const to = L[y < 560 && x > 336 && x < 760 ? 'hair_front' : x < 550 ? 'hair_side_R' : 'hair_side_L'];
      if (to[i * 4 + 3] < 250) { for (let k = 0; k < 3; k++) to[i * 4 + k] = pic[i * 4 + k]; to[i * 4 + 3] = 255; }
    }
  }
}
for (const n of ['hair_side_L', 'hair_side_R', 'hair_front']) { // loose dots that belong to no lock
  const b = L[n], seen = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!b[i * 4 + 3] || seen[i]) continue;
    const part = [i]; seen[i] = 1;
    for (let q = 0; q < part.length; q++) for (const j of [part[q] - 1, part[q] + 1, part[q] - W, part[q] + W]) if (j >= 0 && j < N && !seen[j] && b[j * 4 + 3]) { seen[j] = 1; part.push(j); }
    if (part.length < 150) for (const j of part) { b[j * 4 + 3] = 0; if (L.face[j * 4 + 3]) scrap[j] = 1; }
  }
}
const open = new Uint8Array(N), queue = [0]; open[0] = 1;
while (queue.length) { const i = queue.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !open[j] && L.face[j * 4 + 3] < 128) { open[j] = 1; queue.push(j); } }
const hole = new Uint8Array(N);
for (let i = 0; i < N; i++) if (!open[i] && L.face[i * 4 + 3] < 255) { const x = (i % W) / S, y = Math.floor(i / W) / S; if (L.face[i * 4 + 3] < 128 || inEye(x, y)) { hole[i] = 1; L.face[i * 4 + 3] = 255; } }

// 2. Skin behind the eyes, brows, nose, mouth and hair: smooth, from clean skin only.
const features = ['nose', 'eye_L', 'eye_R', 'iris_L', 'iris_R', 'lash_lower_L', 'lash_lower_R', 'lash_L', 'lash_R', 'brow_L', 'brow_R'];
const overFace = grow(cover([...features, 'hair_side_L', 'hair_side_R', 'hair_front']), Math.round(2 * S));
const overFaceNow = cover([...features, 'hair_side_L', 'hair_side_R', 'hair_front'], 20);
const isSkin = (b, i) => lum(b, i) > 195 && b[i * 4] - b[i * 4 + 2] > 12;
const mouthBox = (i) => { const x = (i % W) / S, y = Math.floor(i / W) / S; return x > 498 && x < 601 && y > 698 && y < 721; };
const eyeArea = (i) => { const x = (i % W) / S, y = Math.floor(i / W) / S; return y > 535 && y < 645 && ((x > 345 && x < 489) || (x > 610 && x < 754)); };
const holes = new Uint8Array(N), good = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const a = L.face[i * 4 + 3]; if (!a) continue;
  const speck = eyeArea(i) && overFace[i];
  if (hole[i] || scrap[i] || overFaceNow[i] || speck || mouthBox(i)) holes[i] = 1; else if (a > 250 && !overFace[i] && isSkin(L.face, i)) good[i] = 1;
}
fill(L.face, holes, good);

// 3. Hair behind the head: hair colours only, never the brown line or the ink.
// Hair the cut tucked under the shoulders would peek out when the head tilts.
for (let i = 0; i < N; i++) { const x = (i % W) / S, y = Math.floor(i / W) / S; if (y > 770 && (x < 426 || x > 673) && L.body[i * 4 + 3] > 0) L.hair_back[i * 4 + 3] = 0; }
const faceNow = cover(['face', 'hair_side_L', 'hair_side_R', 'hair_front', 'body'], 20), faceWide = grow(faceNow, Math.round(3 * S));
const grey = (b, i) => Math.max(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]) - Math.min(b[i * 4], b[i * 4 + 1], b[i * 4 + 2]) < 16 && lum(b, i) > 150;
holes.fill(0); good.fill(0);
for (let i = 0; i < N; i++) { const a = L.hair_back[i * 4 + 3]; if (!a) continue; if (faceNow[i] || lineWide[i]) holes[i] = 1; else if (a > 250 && !faceWide[i] && grey(L.hair_back, i)) good[i] = 1; }
fill(L.hair_back, holes, good);

// 4. The neck behind the chin.
// It simply carries on upwards: every column repeats the first clean pixel below the chin's line.
const chinWide = grow(cover(['face'], 20), Math.round(2 * S));
for (let x = 0; x < W; x++) {
  let y = Math.round(850 * S); while (y > 0 && !chinWide[y * W + x]) y--;
  if (y < 600 * S || L.body[((y + 1) * W + x) * 4 + 3] < 200) continue;
  for (let k = y; k >= 0; k--) { const i = (k * W + x) * 4; if (L.body[i + 3]) for (let c = 0; c < 3; c++) L.body[i + c] = L.body[((y + 1) * W + x) * 4 + c]; }
}

// 5. The iris takes its whole dark ring with it, and the white behind it is plain white.
for (const [s, cx] of [['L', 669.5], ['R', 430.5]]) {
  const iris = L['iris_' + s], eye = L['eye_' + s], lash = L['lash_' + s];
  const ring = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const x = ((i % W) + 0.5) / S - cx, y = (Math.floor(i / W) + 0.5) / S - 585.5, d = Math.hypot(x / 43.2, y / 50.2);
    if (d < 1.05) ring[i] = 1;
    const dark = Math.min(1, Math.max(0, (0.995 - d) * 43 * S + 0.5));
    if (dark > 0 && lash[i * 4 + 3] < 40 && pic[i * 4 + 3] > 250) { for (let k = 0; k < 3; k++) iris[i * 4 + k] = pic[i * 4 + k]; iris[i * 4 + 3] = Math.round(255 * dark); }
    else if (d > 1.0) iris[i * 4 + 3] = 0;
  }
  for (const n of ['lash_', 'lash_lower_']) { // dots of the iris's ring, and pale scraps of skin
    const b = L[n + s], seen = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (b[i * 4 + 3] && lum(b, i) > 165) b[i * 4 + 3] = 0;
      if (!b[i * 4 + 3] || seen[i]) continue;
      const part = [i]; seen[i] = 1;
      for (let q = 0; q < part.length; q++) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) { const j = part[q] + dy * W + dx; if (j >= 0 && j < N && !seen[j] && b[j * 4 + 3]) { seen[j] = 1; part.push(j); } }
      if (part.length < 14 && part.some((j) => ring[j])) for (const j of part) b[j * 4 + 3] = 0;
    }
  }
  const lashNear = grow(cover(['lash_' + s, 'lash_lower_' + s]), Math.round(1.5 * S)); holes.fill(0); good.fill(0);
  for (let i = 0; i < N; i++) { if (!eye[i * 4 + 3]) continue; if (ring[i] || lashNear[i] || lum(eye, i) < 170 || eye[i * 4] - eye[i * 4 + 2] > 4) holes[i] = 1; else good[i] = 1; }
  fill(eye, holes, good);
}
await Promise.all(['face', 'hair_back', 'body', 'eye_L', 'eye_R', 'iris_L', 'iris_R', 'lash_L', 'lash_R', 'lash_lower_L', 'lash_lower_R', 'hair_side_L', 'hair_side_R', 'hair_front'].map((n) => write(n, L[n])));
console.log('cleaned at', W, 'x', H);
