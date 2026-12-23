import sharp from 'sharp';
const [out, ...names] = process.argv.slice(2); const w = 480, h = 522;
const parts = await Promise.all(names.map(async (n, i) => ({ input: await sharp(`my-character/renders/close/${n}.png`).resize(w, h).toBuffer(), left: (i % 3) * w, top: Math.floor(i / 3) * h })));
await sharp({ create: { width: w * 3, height: h * Math.ceil(names.length / 3), channels: 3, background: '#000' } }).composite(parts).png().toFile(out);
