// What searching needs to know about all characters. Only fetched when somebody starts to search.
import type { APIRoute } from 'astro';
import { gallery } from '../../data/characters';

export const GET: APIRoute = () => new Response(JSON.stringify(gallery.map((c) => ({
  id: c.id, name: c.name, role: c.role, category: c.category, kind: c.categoryName, color: c.scene.sky[2],
  tall: [c.art['tall-400'], c.art['tall-800']], wide: [c.art['wide-400'], c.art['wide-800']],
}))), { headers: { 'Content-Type': 'application/json' } });
