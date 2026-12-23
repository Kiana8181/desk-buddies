// The character's face as an app icon, in the format each system wants. All three are just wrapped PNG files.
import sharp from 'sharp';

async function face(picture, { sky, light }, size) {
  const back = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><defs><clipPath id="c"><rect x="16" y="16" width="480" height="480" rx="108"/></clipPath></defs>
    <g clip-path="url(#c)"><rect width="512" height="512" fill="${sky[1]}"/><circle cx="256" cy="250" r="190" fill="${light}"/></g></svg>`);
  const mask = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect x="16" y="16" width="480" height="480" rx="108"/></svg>');
  const head = await sharp(picture).extract({ left: 130, top: 90, width: 840, height: 840 }).resize(512, 512).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const whole = await sharp(back).composite([{ input: head }]).png().toBuffer();
  return sharp(whole).resize(size, size).png().toBuffer();
}

export const png = face;

export async function ico(picture, scene) {
  const sizes = [16, 32, 48, 256], images = await Promise.all(sizes.map((s) => face(picture, scene, s)));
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

export async function icns(picture, scene) {
  const parts = await Promise.all([['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic11', 32], ['ic12', 64]].map(async ([type, size]) => {
    const image = await face(picture, scene, size), head = Buffer.alloc(8);
    head.write(type); head.writeUInt32BE(image.length + 8, 4);
    return Buffer.concat([head, image]);
  }));
  const head = Buffer.alloc(8);
  head.write('icns'); head.writeUInt32BE(8 + parts.reduce((n, p) => n + p.length, 0), 4);
  return Buffer.concat([head, ...parts]);
}
