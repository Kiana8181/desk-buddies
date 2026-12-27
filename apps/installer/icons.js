// The app's icon: the moon from the header, in the format each system wants. All of them are wrapped PNG files.
import sharp from 'sharp';

const MOON = 'M20 15.2A8.4 8.4 0 0 1 8.8 4 8.6 8.6 0 1 0 20 15.2Z';
export const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs><linearGradient id="n" x2=".35" y2="1"><stop stop-color="#59436d"/><stop offset=".55" stop-color="#30263e"/><stop offset="1" stop-color="#1d1a2b"/></linearGradient>
  <linearGradient id="m" x2=".4" y2="1"><stop stop-color="#ffedc7"/><stop offset="1" stop-color="#efcf97"/></linearGradient></defs>
  <rect x="100" y="100" width="824" height="824" rx="188" fill="url(#n)"/><rect x="107" y="107" width="810" height="810" rx="181" fill="none" stroke="#8d759b" stroke-opacity=".6" stroke-width="14"/>
  <g transform="translate(194 206) scale(26)"><path d="${MOON}" fill="url(#m)"/><path d="M17.6 3.2v5.4m-2.7-2.7h5.4" stroke="#f5dcad" stroke-width="1.35" stroke-linecap="round"/></g></svg>`;

export const png = (size) => sharp(Buffer.from(artwork)).resize(size, size).png().toBuffer();

export async function ico() {
  const sizes = [16, 24, 32, 48, 64, 256], images = await Promise.all(sizes.map(png));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let at = head.length;
  images.forEach((image, i) => {
    const o = 6 + 16 * i;
    head[o] = head[o + 1] = sizes[i] % 256; // 0 means 256
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(image.length, o + 8); head.writeUInt32LE(at, o + 12);
    at += image.length;
  });
  return Buffer.concat([head, ...images]);
}

export async function icns() {
  const parts = await Promise.all([['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]].map(async ([type, size]) => {
    const image = await png(size), head = Buffer.alloc(8);
    head.write(type); head.writeUInt32BE(image.length + 8, 4);
    return Buffer.concat([head, image]);
  }));
  const head = Buffer.alloc(8);
  head.write('icns'); head.writeUInt32BE(8 + parts.reduce((n, p) => n + p.length, 0), 4);
  return Buffer.concat([head, ...parts]);
}
