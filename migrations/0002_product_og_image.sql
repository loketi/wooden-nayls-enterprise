-- 0002_product_og_image.sql
--
-- Store the pre-generated Open Graph image for a product's share page.
--
-- WhatsApp and other link previews cannot run JavaScript, so /p/<slug>/ is
-- server-rendered and points og:image at an absolute URL. The upload flow
-- generates a 1200x630 JPEG derivative (target under 300 KB) and records its R2
-- key here. R2 stays private; the file is served through /media/<key>.
--
-- Apply deliberately (never on deploy):
--   npm run db:migrate:local
--   npm run db:migrate:demo
--   npm run db:migrate:production

ALTER TABLE products ADD COLUMN og_r2_key TEXT;
