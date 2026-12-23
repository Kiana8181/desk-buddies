// Social networks do not accept SVG previews, so each character also gets a 1200x630 PNG.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { readAsset, stillFor } from '../../lib/artwork';

export async function getStaticPaths() {
  return (await getCollection('characters')).map((c) => ({ params: { id: c.id }, props: c.data }));
}

export const GET: APIRoute = async ({ params, props }) => {
  const character = await sharp(await stillFor(params.id!, props as any)).resize({ height: 590 }).png().toBuffer();
  const [near, mid, far] = props.scene.sky;
  const sky = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><radialGradient id="s" cx=".5" cy=".45" r=".7"><stop stop-color="${near}"/><stop offset=".45" stop-color="${mid}"/><stop offset="1" stop-color="${far}"/></radialGradient><path fill="url(#s)" d="M0 0h1200v630H0z"/><circle cx="600" cy="270" r="250" fill="${props.scene.light}"/></svg>`;
  const scene = await sharp(await readAsset(params.id!, 'scene.svg')).resize(1200, 630, { fit: 'cover', position: 'bottom' }).png().toBuffer();
  const picture = await sharp(Buffer.from(sky))
    .composite([{ input: scene }, { input: character, gravity: 'south' }]).png().toBuffer();
  return new Response(new Uint8Array(picture), { headers: { 'Content-Type': 'image/png' } });
};
