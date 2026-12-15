-- 0001_initial_schema.sql
--
-- Initial schema for projects, products, categories, media and settings.
--
-- Rules from AGENTS.md that are enforced here:
--   * progress_status is independent of publish_state (projects only).
--   * publish_state is draft | scheduled | published | archived.
--   * a scheduled item must have a publish_at timestamp (stored in UTC ISO).
--   * drafts and archived items are never public; the public visibility rule
--     itself lives in src/lib/visibility.ts so code and tests share it.
--   * media is polymorphic (owner_type + owner_id); the lowest position image is
--     the cover/main image. A YouTube item stores external_url, never r2_key.
--
-- Apply deliberately (never on deploy):
--   npm run db:migrate:local
--   npm run db:migrate:demo
--   npm run db:migrate:production

CREATE TABLE categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT    NOT NULL UNIQUE,
  name        TEXT    NOT NULL,
  description TEXT,
  position    INTEGER NOT NULL DEFAULT 0,
  is_sample   INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX categories_position_idx ON categories (position, name);

CREATE TABLE projects (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  slug            TEXT    NOT NULL UNIQUE,
  title           TEXT    NOT NULL,
  description     TEXT    NOT NULL,
  location        TEXT,
  progress_status TEXT    NOT NULL DEFAULT 'completed'
                    CHECK (progress_status IN ('upcoming', 'in_progress', 'completed')),
  publish_state   TEXT    NOT NULL DEFAULT 'draft'
                    CHECK (publish_state IN ('draft', 'scheduled', 'published', 'archived')),
  -- ISO UTC timestamps are validated in the app (zod) before they reach D1.
  -- SQLite's GLOB in a CHECK constraint hits a pattern-complexity limit here.
  publish_at      TEXT    CHECK (publish_at IS NULL OR length(publish_at) >= 20),
  is_sample       INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (publish_state <> 'scheduled' OR publish_at IS NOT NULL)
);

CREATE INDEX projects_publish_idx ON projects (publish_state, publish_at);
CREATE INDEX projects_progress_idx ON projects (progress_status);

CREATE TABLE products (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT    NOT NULL UNIQUE,
  name          TEXT    NOT NULL,
  description   TEXT    NOT NULL,
  category_id   INTEGER REFERENCES categories (id) ON DELETE SET NULL,
  price_kes     INTEGER NOT NULL CHECK (price_kes >= 0),
  old_price_kes INTEGER CHECK (old_price_kes IS NULL OR old_price_kes >= 0),
  publish_state TEXT    NOT NULL DEFAULT 'draft'
                  CHECK (publish_state IN ('draft', 'scheduled', 'published', 'archived')),
  -- ISO UTC timestamps are validated in the app (zod) before they reach D1.
  publish_at    TEXT    CHECK (publish_at IS NULL OR length(publish_at) >= 20),
  is_sample     INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (publish_state <> 'scheduled' OR publish_at IS NOT NULL)
);

CREATE INDEX products_publish_idx ON products (publish_state, publish_at);
CREATE INDEX products_category_idx ON products (category_id);

CREATE TABLE media (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_type   TEXT    NOT NULL CHECK (owner_type IN ('project', 'product')),
  owner_id     INTEGER NOT NULL,
  kind         TEXT    NOT NULL CHECK (kind IN ('image', 'video', 'youtube')),
  r2_key       TEXT,
  external_url TEXT,
  alt          TEXT    NOT NULL,
  position     INTEGER NOT NULL DEFAULT 0,
  width        INTEGER CHECK (width IS NULL OR width > 0),
  height       INTEGER CHECK (height IS NULL OR height > 0),
  byte_size    INTEGER CHECK (byte_size IS NULL OR byte_size > 0),
  content_type TEXT,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (position >= 0),
  CHECK (
    (kind = 'youtube' AND external_url IS NOT NULL AND r2_key IS NULL) OR
    (kind IN ('image', 'video') AND r2_key IS NOT NULL AND external_url IS NULL)
  )
);

-- The lowest position image is the cover/main image. Media rows are ordered by
-- (position, id) so the order is stable even when positions are equal.
CREATE INDEX media_owner_position_idx ON media (owner_type, owner_id, position, id);

CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
