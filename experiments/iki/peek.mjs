import sharp from 'sharp';
const [out, x, y, w, h, z, ...names] = process.argv.slice(2); const [X, Y, Wd, Hh, Z] = [x, y, w, h, z].map(Number);
const cols = 3, parts = [];
for (const [i, n] of names.entries()) {
  const top = await sharp(`my-character/layers/${n}.png`).extract({ left: X, top: Y, width: Wd, height: Hh }).resize(Wd * Z, Hh * Z, { kernel: 'nearest' }).png().toBuffer();
  parts.push({ input: top, left: (i % cols) * (Wd * Z + 6), top: Math.floor(i / cols) * (Hh * Z + 6) });
}
await sharp({ create: { width: cols * (Wd * Z + 6), height: Math.ceil(names.length / cols) * (Hh * Z + 6), channels: 3, background: '#c03ad0' } }).composite(parts).png().toFile(out);
