import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The packs, pictures and the catalog are made by "npm run packs". While developing they are served from
// there; a finished website carries a copy, unless ASSETS_URL says that a CDN has them.
const published = path.resolve(process.env.BUILD_DIR || fileURLToPath(new URL('../../build', import.meta.url)), 'cdn');
const TYPES = { '.json': 'application/json', '.iki': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const publishedFiles = {
  name: 'published-files',
  hooks: {
    'astro:server:setup': ({ server }) => {
      server.middlewares.use(async (request, response, next) => {
        const { pathname } = new URL(request.url, 'http://localhost'), file = path.join(published, decodeURIComponent(pathname));
        if (!/^\/(packs|art|catalog)\//.test(pathname) || !file.startsWith(published + path.sep) || !(await fs.stat(file).catch(() => null))?.isFile()) return next();
        response.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
        createReadStream(file).pipe(response);
      });
    },
    'astro:build:done': async ({ dir }) => {
      if (!process.env.ASSETS_URL) await fs.cp(published, fileURLToPath(dir), { recursive: true });
    },
  },
};

export default defineConfig({
  // Search engines need full addresses. Set SITE_URL to the real domain when building for the server.
  site: process.env.SITE_URL || 'http://localhost:8080',
  trailingSlash: 'always',
  integrations: [sitemap(), publishedFiles],
  // Keep scripts in files, so nginx can forbid inline scripts completely.
  vite: { build: { assetsInlineLimit: 0 } },
});
