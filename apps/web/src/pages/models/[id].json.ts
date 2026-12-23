// The moving model. An .iki file is JSON, and with this ending nginx knows it can compress it.
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { readAsset } from '../../lib/artwork';

export async function getStaticPaths() {
  return (await getCollection('characters')).map((c) => ({ params: { id: c.id }, props: { file: c.data.model } }));
}

export const GET: APIRoute = async ({ params, props }) =>
  new Response(new Uint8Array(await readAsset(params.id!, props.file)), { headers: { 'Content-Type': 'application/json' } });
