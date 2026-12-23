// How far is the model at rest from the picture itself?
import sharp from 'sharp';
const crop = { left: 170, top: 120, width: 790, height: 860 };
const a = await sharp('my-character/renders/close/rest.png').resize(790, 860).removeAlpha().raw().toBuffer();
const pic = await sharp('my-character/picture.png').resize(1100, 1100).png().toBuffer();
const flat = await sharp({ create: { width: 1100, height: 1100, channels: 3, background: '#5a4a8a' } }).composite([{ input: pic }]).png().toBuffer();
const b = await sharp(flat).extract(crop).removeAlpha().raw().toBuffer();
let off = 0; for (let i = 0; i < a.length; i += 3) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 40) off++;
console.log('clearly different from the picture at rest:', (100 * off / (a.length / 3)).toFixed(2) + '%');
