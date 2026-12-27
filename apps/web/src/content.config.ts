import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORIES } from './data/site';

const seam = z.array(z.tuple([z.number(), z.number()])).length(3);

// The website reads the same manifests as the desktop app. A manifest with a
// missing or misspelled field stops the build instead of reaching visitors.
const characters = defineCollection({
  loader: glob({
    base: '../../characters',
    pattern: '*/manifest.json',
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    tagline: z.string().max(120),
    category: z.enum(Object.keys(CATEGORIES) as [string, ...string[]]),
    theme: z.string().regex(/^#[0-9a-f]{6}$/),
    // Colours behind characters/<id>/scene.svg: sky from the light outwards, the moon or sun, the ground.
    scene: z.object({ sky: z.array(z.string()).length(3), light: z.string(), ground: z.string() }),
    about: z.string(),
    reactions: z.array(z.string()),
    model: z.string(),
    picture: z.string(),
    // The desk accent, colours of the hands and sleeves, and where the sleeves are sewn on.
    desk: z.object({
      accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
      colors: z.object({ skin: z.string(), skinInk: z.string(), cloth: z.string(), fold: z.string(), lining: z.string(), trim: z.string() }),
      seams: z.object({ type: seam, mouse: seam }),
      reach: z.object({ typing: z.tuple([z.number(), z.number()]), mouse: z.number() }).optional(), // for narrow shoulders: where the hands work
    }),
  }),
});

export const collections = { characters };
