// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// Canonical site origin, used for absolute URLs (Open Graph, sitemap, WhatsApp
// share links). Each Cloudflare environment sets SITE_URL; the fallback is only
// for local development.
const site = process.env.SITE_URL ?? 'https://wooden-nayls-demo.YOUR-SUBDOMAIN.workers.dev';

export default defineConfig({
  site,
  // Everything is server-rendered through the Worker (public visibility rules and
  // Access-protected admin routes are evaluated per request).
  output: 'server',
  adapter: cloudflare({
    // Images are resized in the browser before upload and served from R2 through
    // /media/*. We do not need Cloudflare Images transformations at runtime.
    imageService: 'passthrough',
  }),
  // No Astro sessions: admin identity comes from the verified Cloudflare Access
  // JWT. This avoids provisioning a KV namespace we do not use.
  session: false,
});
