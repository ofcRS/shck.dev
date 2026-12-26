// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://shck.dev',
  // The game is static files in public/, which the sitemap does not see by itself.
  integrations: [sitemap({ customPages: ['https://shck.dev/wormbuster/'] })],
  redirects: {
    '/blog/notion-mcp': '/posts/notion-mcp/',
    '/blog': '/posts/',
  },
  markdown: { shikiConfig: { theme: 'github-light' } },
});
