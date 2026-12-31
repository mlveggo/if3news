import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// For a custom domain, set SITE_URL=https://example.org and BASE_PATH=/ as
// repository variables (Settings > Secrets and variables > Actions > Variables).
export default defineConfig({
  site: process.env.SITE_URL || 'https://mlveggo.github.io',
  base: process.env.BASE_PATH || '/if3news',
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !/\/(search|instagram)\/$/.test(page) })],
});
