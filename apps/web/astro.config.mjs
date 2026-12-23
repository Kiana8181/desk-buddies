import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Search engines need full addresses. Set SITE_URL to the real domain when building for the server.
  site: process.env.SITE_URL || 'http://localhost:8080',
  trailingSlash: 'always',
  integrations: [sitemap()],
  // Keep scripts in files, so nginx can forbid inline scripts completely.
  vite: { build: { assetsInlineLimit: 0 } },
});
