-- 0003_media_variants.sql
--
-- Store the small browser-generated derivatives for an uploaded image.
--
-- The admin area resizes photos in the browser before upload (AGENTS.md
-- section 5): a main WebP capped at 1600 px, a 600 px WebP thumbnail for cards
-- and admin lists, and a 1200x630 JPEG for link previews. Every derivative gets
-- its own random R2 key. All keys are nullable so existing rows (and the demo
-- seed) keep working; the public pages fall back to the main image.
--
-- Apply deliberately (never on deploy):
--   npm run db:migrate:local
--   npm run db:migrate:demo
--   npm run db:migrate:production

ALTER TABLE media ADD COLUMN thumb_r2_key TEXT;
ALTER TABLE media ADD COLUMN og_r2_key TEXT;
