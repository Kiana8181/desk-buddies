// Reads a character's files while the site is being built.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { VIEW, deskMarkup } from '../../../../packages/engine/desk.js';

// The build always runs inside apps/web, like the paths in content.config.ts.
export const readAsset = (id: string, file: string) => readFile(path.resolve('../../characters', id, file));

// One still picture: the character with the desk in front, cut to the visible part.
export async function stillFor(id: string, data: { picture: string; desk: any }) {
  const [left, top, width, height] = VIEW;
  const figure = await sharp(await readAsset(id, data.picture)).extract({ left, top, width, height: 1100 - top }).toBuffer();
  const desk = await sharp(Buffer.from(deskMarkup(data.desk))).resize(width, height).png().toBuffer();
  return sharp({ create: { width, height, channels: 4, background: '#0000' } })
    .composite([{ input: figure, left: 0, top: 0 }, { input: desk }]).png().toBuffer();
}
