// The landscape behind each character: /scenes/rowan.svg
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { readAsset } from '../../lib/artwork';

export async function getStaticPaths() {
  return (await getCollection('characters')).map((c) => ({ params: { id: c.id } }));
}

export const GET: APIRoute = async ({ params }) =>
  new Response(new Uint8Array(await readAsset(params.id!, 'scene.svg')), { headers: { 'Content-Type': 'image/svg+xml' } });
