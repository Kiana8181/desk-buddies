// The character without its desk. It stands on stage until the moving model has loaded.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { readAsset } from '../../lib/artwork';

export async function getStaticPaths() {
  return (await getCollection('characters')).map((c) => ({ params: { id: c.id }, props: { file: c.data.picture } }));
}

export const GET: APIRoute = async ({ params, props }) =>
  new Response(new Uint8Array(await readAsset(params.id!, props.file)), { headers: { 'Content-Type': 'image/webp' } });
