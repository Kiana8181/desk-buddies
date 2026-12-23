// Clears the backdrop from the outside in, stopping at the drawn outline.
// The hair is the backdrop's own grey, so removing "that colour" would remove the hair too.
import sharp from 'sharp';
const [src, out] = process.argv.slice(2);
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info, n = w * h, BG = 219;
const lum = new Uint8Array(n);
for (let i = 0; i < n; i++) lum[i] = Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
const outside = new Uint8Array(n), stack = [];
const visit = (i) => { if (!outside[i] && lum[i] > 206) { outside[i] = 1; stack.push(i); } };
for (let x = 0; x < w; x++) visit(x);
for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
// Two small gaps between the hair tips and the collar, closed off by the drawing (picture pixels).
for (const [x, y] of JSON.parse(process.argv[4] ?? '[]')) visit(y * w + x);
while (stack.length) { const i = stack.pop(), x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < n - w) visit(i + w); }
// The outline's outer pixels are a mix of line and backdrop: work out how much is line, and keep only that.
const rgba = Buffer.alloc(n * 4), R = 3;
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const i = y * w + x;
  if (outside[i]) continue;
  let near = false, dark = i;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const j = Y * w + X; if (outside[j]) { if (dx * dx + dy * dy <= 5) near = true; } else if (lum[j] < lum[dark]) dark = j;
  }
  let a = 255, from = i;
  if (near) { from = dark; a = Math.round(255 * Math.min(1, Math.max(0, (BG - lum[i]) / Math.max(1, BG - lum[dark])))); }
  rgba[i * 4] = data[from * 3]; rgba[i * 4 + 1] = data[from * 3 + 1]; rgba[i * 4 + 2] = data[from * 3 + 2]; rgba[i * 4 + 3] = a;
}
await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toFile(out);
console.log('cleared', (100 * outside.reduce((a, b) => a + b, 0) / n).toFixed(1) + '%');
