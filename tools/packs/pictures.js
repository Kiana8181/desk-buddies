// Pictures made from a character's own artwork: small cards for the website, the face for the app's list
// and the preview that social networks show.
import sharp from 'sharp';
import { VIEW, deskMarkup } from '../../packages/engine/desk.js';

export const RECIPE = '2'; // raise it when a picture below changes or is added, so nobody keeps an old one from a cache
const [LEFT, TOP, WIDTH, HEIGHT] = VIEW;
const svg = (w, h, inside) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inside}</svg>`);

// The character with the desk in front, cut to the visible part, on nothing.
export async function still({ manifest, files }, pose) {
  const figure = await sharp(files['picture.webp']).extract({ left: LEFT, top: TOP, width: WIDTH, height: 1100 - TOP }).toBuffer();
  const desk = await sharp(Buffer.from(deskMarkup(manifest.desk, pose))).resize(WIDTH, HEIGHT).png().toBuffer();
  return sharp({ create: { width: WIDTH, height: HEIGHT, channels: 4, background: '#0000' } })
    .composite([{ input: figure, left: 0, top: 0 }, { input: desk }]).png().toBuffer();
}

export async function thumb(character) {
  return sharp(await still(character)).extract({ left: 0, top: 0, width: WIDTH, height: WIDTH }).resize(96, 96).webp({ quality: 82 }).toBuffer();
}

// The whole little scene as one flat picture, so a card needs one small request and no drawing.
export async function card({ manifest: { scene }, files }, figure, width, height, { sun = 0.47, top = 0.05, tall = 0.89 } = {}) {
  const [, mid, dark] = scene.sky, r = (width * sun) / 2, cy = height * top + r, tallness = Math.round(height * tall), glow = width * 0.08;
  const sky = svg(width, height, `<defs><radialGradient id="s" cx=".58" cy=".34" r=".76"><stop stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></radialGradient>
    <filter id="b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${glow}"/></filter></defs>
    <path fill="url(#s)" d="M0 0h${width}v${height}H0z"/><circle cx="${width / 2}" cy="${cy}" r="${r}" fill="${scene.light}" opacity=".5" filter="url(#b)"/><circle cx="${width / 2}" cy="${cy}" r="${r}" fill="${scene.light}" opacity=".94"/>`);
  const shade = svg(width, height, `<linearGradient id="g" x2="0" y2="1"><stop stop-color="#0b0a1c" stop-opacity=".14"/><stop offset=".35" stop-color="#0b0a1c" stop-opacity="0"/><stop offset=".72" stop-color="#15131e" stop-opacity="0"/><stop offset="1" stop-color="#15131e" stop-opacity=".38"/></linearGradient><path fill="url(#g)" d="M0 0h${width}v${height}H0z"/>`);
  const land = await sharp(files['scene.svg'], { density: 72 }).resize(width, height, { fit: 'cover', position: 'bottom' }).png().toBuffer();
  const buddy = await sharp(figure).resize({ height: tallness }).png().toBuffer();
  const { width: across } = await sharp(buddy).metadata(), left = Math.round((width - across) / 2);
  return sharp(sky).composite([{ input: land }, { input: shade }, { input: buddy, left, top: height - tallness }]);
}

// name -> how to make it. Everything here ends up in the "art" folder with its fingerprint in the name.
export async function siteArt(character) {
  const figure = await still(character), typing = await still(character, { typing: true }), webp = async (image, quality = 80) => (await image).webp({ quality }).toBuffer();
  const picture = character.files['picture.webp'];
  const wide = await (await card(character, figure, 800, 470)).png().toBuffer(), tall = await (await card(character, figure, 800, 680)).png().toBuffer();
  return {
    'wide-400.webp': await webp(sharp(wide).resize(400)),
    'wide-800.webp': await webp(sharp(wide), 76),
    'tall-400.webp': await webp(sharp(tall).resize(400)),
    'tall-800.webp': await webp(sharp(tall), 76),
    'picture-440.webp': await webp(sharp(picture).resize(440), 84),
    'picture-880.webp': await webp(sharp(picture).resize(880), 82),
    // The buddy on nothing, for the small drawings of what the app can do.
    'buddy-440.webp': await webp(sharp(figure).resize(440), 84),
    'typing-440.webp': await webp(sharp(typing).resize(440), 84),
    // Social networks do not accept WebP everywhere, so this one is a PNG.
    'social.png': await (await card(character, figure, 1200, 630, { sun: 0.4, top: 0.05, tall: 0.94 })).png({ palette: true, quality: 90 }).toBuffer(),
  };
}
