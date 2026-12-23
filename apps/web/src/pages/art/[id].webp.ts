// A still picture of each character, for cards and portraits: /art/rowan.webp
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { stillFor } from '../../lib/artwork';

export async function getStaticPaths() {
  return (await getCollection('characters')).map((c) => ({ params: { id: c.id }, props: c.data }));
}

export const GET: APIRoute = async ({ params, props }) => {
  const picture = await sharp(await stillFor(params.id!, props as any)).webp({ quality: 88 }).toBuffer();
  return new Response(new Uint8Array(picture), { headers: { 'Content-Type': 'image/webp' } });
};
