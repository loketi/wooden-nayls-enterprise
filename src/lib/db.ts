/**
 * Typed data access for D1.
 *
 * Rules:
 *   * Every query is parameterised with `.bind(...)`. Never interpolate values
 *     into SQL.
 *   * Public reads call the shared visibility rule in src/lib/visibility.ts.
 *     Rows are selected by their own fields and filtered in one place so the
 *     rule cannot drift between queries.
 *   * This module is server-only: `cloudflare:workers` is not available in the
 *     browser or in plain Node scripts. Seed/reset scripts use Wrangler instead.
 */

import { env } from 'cloudflare:workers';

import { filterPubliclyVisible, isPubliclyVisible } from './visibility';
import type { ProgressStatus, PublishState } from './visibility';

export interface CategoryRow {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectRow {
  id: number;
  slug: string;
  title: string;
  description: string;
  location: string | null;
  progress_status: ProgressStatus;
  publish_state: PublishState;
  publish_at: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface ProductRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  category_id: number | null;
  price_kes: number;
  old_price_kes: number | null;
  /** R2 key of the 1200x630 JPEG Open Graph derivative, when generated. */
  og_r2_key: string | null;
  publish_state: PublishState;
  publish_at: string | null;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface ProductWithCategoryRow extends ProductRow {
  category_name: string | null;
  category_slug: string | null;
}

export type MediaOwnerType = 'project' | 'product';
export type MediaKind = 'image' | 'video' | 'youtube';

export interface MediaRow {
  id: number;
  owner_type: MediaOwnerType;
  owner_id: number;
  kind: MediaKind;
  r2_key: string | null;
  external_url: string | null;
  alt: string;
  position: number;
  width: number | null;
  height: number | null;
  byte_size: number | null;
  content_type: string | null;
  thumb_r2_key: string | null;
  og_r2_key: string | null;
  created_at: string;
}

export interface PublicListOptions {
  /** Current time; supplied by tests or callers that need a fixed clock. */
  now?: Date | number;
}

export interface PublicProjectListOptions extends PublicListOptions {
  /** Public projects page status filter (upcoming | in_progress | completed). */
  progressStatus?: ProgressStatus;
}

export interface PublicProductListOptions extends PublicListOptions {
  /** Filter by category slug (the simple category filter in AGENTS.md). */
  categorySlug?: string;
}

function database(): D1Database {
  if (!env.DB) {
    throw new Error('The D1 binding "DB" is not configured for this environment.');
  }
  return env.DB;
}

/** All categories, in the order the owner arranged them. */
export async function listCategories(): Promise<CategoryRow[]> {
  const { results } = await database()
    .prepare(
      `SELECT id, slug, name, description, position, is_sample, created_at, updated_at
       FROM categories
       ORDER BY position ASC, name ASC`,
    )
    .all<CategoryRow>();

  return results;
}

/** Public projects, newest first, using the shared visibility rule. */
export async function listPublicProjects(
  options: PublicProjectListOptions = {},
): Promise<ProjectRow[]> {
  const statement = options.progressStatus
    ? database()
        .prepare(
          `SELECT id, slug, title, description, location, progress_status,
                  publish_state, publish_at, is_sample, created_at, updated_at
           FROM projects
           WHERE progress_status = ?
           ORDER BY created_at DESC, id DESC`,
        )
        .bind(options.progressStatus)
    : database().prepare(
        `SELECT id, slug, title, description, location, progress_status,
                publish_state, publish_at, is_sample, created_at, updated_at
         FROM projects
         ORDER BY created_at DESC, id DESC`,
      );

  const { results } = await statement.all<ProjectRow>();
  return filterPubliclyVisible(results, options.now ?? Date.now());
}

/** A project by slug, or null when missing or not public at this moment. */
export async function findPublicProjectBySlug(
  slug: string,
  options: PublicListOptions = {},
): Promise<ProjectRow | null> {
  const project = await database()
    .prepare(
      `SELECT id, slug, title, description, location, progress_status,
              publish_state, publish_at, is_sample, created_at, updated_at
       FROM projects
       WHERE slug = ?
       LIMIT 1`,
    )
    .bind(slug)
    .first<ProjectRow>();

  if (!project) return null;
  return isPubliclyVisible(project, options.now ?? Date.now()) ? project : null;
}

/** Public products, newest first, optionally filtered by category slug. */
export async function listPublicProducts(
  options: PublicProductListOptions = {},
): Promise<ProductWithCategoryRow[]> {
  const categorySlug = options.categorySlug?.trim();
  const statement = categorySlug
    ? database()
        .prepare(
          `SELECT p.id, p.slug, p.name, p.description, p.category_id, p.price_kes,
                  p.old_price_kes, p.og_r2_key, p.publish_state, p.publish_at, p.is_sample,
                  p.created_at, p.updated_at,
                  c.name AS category_name, c.slug AS category_slug
           FROM products p
           LEFT JOIN categories c ON c.id = p.category_id
           WHERE c.slug = ?
           ORDER BY p.created_at DESC, p.id DESC`,
        )
        .bind(categorySlug)
    : database().prepare(
        `SELECT p.id, p.slug, p.name, p.description, p.category_id, p.price_kes,
                p.old_price_kes, p.og_r2_key, p.publish_state, p.publish_at, p.is_sample,
                p.created_at, p.updated_at,
                c.name AS category_name, c.slug AS category_slug
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         ORDER BY p.created_at DESC, p.id DESC`,
      );

  const { results } = await statement.all<ProductWithCategoryRow>();
  return filterPubliclyVisible(results, options.now ?? Date.now());
}

/** A product by slug, or null when missing or not public at this moment. */
export async function findPublicProductBySlug(
  slug: string,
  options: PublicListOptions = {},
): Promise<ProductWithCategoryRow | null> {
  const product = await database()
    .prepare(
      `SELECT p.id, p.slug, p.name, p.description, p.category_id, p.price_kes,
              p.old_price_kes, p.og_r2_key, p.publish_state, p.publish_at, p.is_sample,
              p.created_at, p.updated_at,
              c.name AS category_name, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ?
       LIMIT 1`,
    )
    .bind(slug)
    .first<ProductWithCategoryRow>();

  if (!product) return null;
  return isPubliclyVisible(product, options.now ?? Date.now()) ? product : null;
}

/**
 * Media for one project or product, in display order. The lowest position
 * image is the cover (projects) or main image (products).
 */
export async function listMedia(
  ownerType: MediaOwnerType,
  ownerId: number,
): Promise<MediaRow[]> {
  const { results } = await database()
    .prepare(
      `SELECT id, owner_type, owner_id, kind, r2_key, external_url, alt, position,
              width, height, byte_size, content_type, thumb_r2_key, og_r2_key, created_at
       FROM media
       WHERE owner_type = ? AND owner_id = ?
       ORDER BY position ASC, id ASC`,
    )
    .bind(ownerType, ownerId)
    .all<MediaRow>();

  return results;
}

/** First image in display order, or null when the owner has no image yet. */
export function firstImage(media: readonly MediaRow[]): MediaRow | null {
  return media.find((item) => item.kind === 'image') ?? null;
}

/** Read a setting value, or null when it has never been set. */
export async function getSetting(key: string): Promise<string | null> {
  const row = await database()
    .prepare('SELECT value FROM settings WHERE key = ? LIMIT 1')
    .bind(key)
    .first<{ value: string }>();

  return row?.value ?? null;
}

/** Insert or replace a setting value. */
export async function setSetting(key: string, value: string): Promise<void> {
  await database()
    .prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT (key) DO UPDATE
         SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(key, value)
    .run();
}

export interface AdminProjectListRow extends ProjectRow {
  cover_r2_key: string | null;
  cover_thumb_r2_key: string | null;
  cover_alt: string | null;
  image_count: number;
  video_count: number;
}

export async function countProjectsByPublishState(): Promise<Record<PublishState, number>> {
  const { results } = await database()
    .prepare(`SELECT publish_state, COUNT(*) as count FROM projects GROUP BY publish_state`)
    .all<{ publish_state: PublishState; count: number }>();
  const counts: Record<PublishState, number> = { draft: 0, scheduled: 0, published: 0, archived: 0 };
  for (const row of results) counts[row.publish_state] = row.count;
  return counts;
}

export async function countProductsByPublishState(): Promise<Record<PublishState, number>> {
  const { results } = await database()
    .prepare(`SELECT publish_state, COUNT(*) as count FROM products GROUP BY publish_state`)
    .all<{ publish_state: PublishState; count: number }>();
  const counts: Record<PublishState, number> = { draft: 0, scheduled: 0, published: 0, archived: 0 };
  for (const row of results) counts[row.publish_state] = row.count;
  return counts;
}

export async function listAdminProjects(): Promise<AdminProjectListRow[]> {
  const { results } = await database()
    .prepare(
      `SELECT p.id, p.slug, p.title, p.description, p.location, p.progress_status,
              p.publish_state, p.publish_at, p.is_sample, p.created_at, p.updated_at,
              (
                SELECT m.r2_key FROM media m
                WHERE m.owner_type = 'project' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS cover_r2_key,
              (
                SELECT m.thumb_r2_key FROM media m
                WHERE m.owner_type = 'project' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS cover_thumb_r2_key,
              (
                SELECT m.alt FROM media m
                WHERE m.owner_type = 'project' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS cover_alt,
              (
                SELECT COUNT(*) FROM media m
                WHERE m.owner_type = 'project' AND m.owner_id = p.id AND m.kind = 'image'
              ) AS image_count,
              (
                SELECT COUNT(*) FROM media m
                WHERE m.owner_type = 'project' AND m.owner_id = p.id AND (m.kind = 'video' OR m.kind = 'youtube')
              ) AS video_count
       FROM projects p
       ORDER BY p.updated_at DESC, p.id DESC`,
    )
    .all<AdminProjectListRow>();
  return results;
}

export async function getProjectById(id: number): Promise<ProjectRow | null> {
  return await database()
    .prepare(
      `SELECT id, slug, title, description, location, progress_status,
              publish_state, publish_at, is_sample, created_at, updated_at
       FROM projects WHERE id = ? LIMIT 1`,
    )
    .bind(id)
    .first<ProjectRow>();
}

export async function projectSlugExists(slug: string, excludeId?: number): Promise<boolean> {
  const row = excludeId
    ? await database()
        .prepare(`SELECT 1 AS found FROM projects WHERE slug = ? AND id <> ? LIMIT 1`)
        .bind(slug, excludeId)
        .first<{ found: number }>()
    : await database()
        .prepare(`SELECT 1 AS found FROM projects WHERE slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ found: number }>();
  return Boolean(row);
}

export interface ProjectWriteInput {
  slug: string;
  title: string;
  description: string;
  location: string | null;
  progress_status: ProgressStatus;
  publish_state: PublishState;
  publish_at: string | null;
}

export async function createProject(input: ProjectWriteInput): Promise<number> {
  const row = await database()
    .prepare(
      `INSERT INTO projects (slug, title, description, location, progress_status, publish_state, publish_at, is_sample)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)
       RETURNING id`,
    )
    .bind(
      input.slug,
      input.title,
      input.description,
      input.location,
      input.progress_status,
      input.publish_state,
      input.publish_at,
    )
    .first<{ id: number }>();
  if (!row) throw new Error('Could not save the project.');
  return row.id;
}

export async function updateProject(id: number, input: Omit<ProjectWriteInput, 'slug'>): Promise<boolean> {
  const result = await database()
    .prepare(
      `UPDATE projects
       SET title = ?, description = ?, location = ?, progress_status = ?,
           publish_state = ?, publish_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .bind(
      input.title,
      input.description,
      input.location,
      input.progress_status,
      input.publish_state,
      input.publish_at,
      id,
    )
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function deleteDraftProject(id: number): Promise<boolean> {
  const db = database();
  await db.prepare(`DELETE FROM media WHERE owner_type = 'project' AND owner_id = ?`).bind(id).run();
  const result = await db
    .prepare(`DELETE FROM projects WHERE id = ? AND publish_state = 'draft'`)
    .bind(id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function getMediaById(id: number): Promise<MediaRow | null> {
  return await database()
    .prepare(
      `SELECT id, owner_type, owner_id, kind, r2_key, external_url, alt, position,
              width, height, byte_size, content_type, thumb_r2_key, og_r2_key, created_at
       FROM media WHERE id = ? LIMIT 1`,
    )
    .bind(id)
    .first<MediaRow>();
}

export async function nextMediaPosition(ownerType: MediaOwnerType, ownerId: number): Promise<number> {
  const row = await database()
    .prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM media WHERE owner_type = ? AND owner_id = ?`)
    .bind(ownerType, ownerId)
    .first<{ next_pos: number }>();
  return row?.next_pos ?? 0;
}

export interface MediaInsertInput {
  owner_type: MediaOwnerType;
  owner_id: number;
  kind: MediaKind;
  r2_key: string | null;
  external_url: string | null;
  alt: string;
  position: number;
  width: number | null;
  height: number | null;
  byte_size: number | null;
  content_type: string | null;
  thumb_r2_key?: string | null;
  og_r2_key?: string | null;
}

export async function insertMedia(input: MediaInsertInput): Promise<number> {
  const row = await database()
    .prepare(
      `INSERT INTO media (owner_type, owner_id, kind, r2_key, external_url, alt, position, width, height, byte_size, content_type, thumb_r2_key, og_r2_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
    )
    .bind(
      input.owner_type,
      input.owner_id,
      input.kind,
      input.r2_key,
      input.external_url,
      input.alt,
      input.position,
      input.width,
      input.height,
      input.byte_size,
      input.content_type,
      input.thumb_r2_key ?? null,
      input.og_r2_key ?? null,
    )
    .first<{ id: number }>();
  if (!row) throw new Error('Could not save the photo or video.');
  return row.id;
}

export async function updateMediaAlt(id: number, alt: string): Promise<boolean> {
  const result = await database()
    .prepare(`UPDATE media SET alt = ? WHERE id = ?`)
    .bind(alt, id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function deleteMediaRow(id: number): Promise<boolean> {
  const result = await database().prepare(`DELETE FROM media WHERE id = ?`).bind(id).run();
  return (result.meta.changes ?? 0) > 0;
}

export async function makeMediaCover(mediaId: number, ownerType: MediaOwnerType, ownerId: number): Promise<void> {
  // Move selected image to position -1 then renormalise to 0..n in current order.
  const db = database();
  await db.prepare(`UPDATE media SET position = position + 1 WHERE owner_type = ? AND owner_id = ?`).bind(ownerType, ownerId).run();
  await db.prepare(`UPDATE media SET position = 0 WHERE id = ? AND owner_type = ? AND owner_id = ?`).bind(mediaId, ownerType, ownerId).run();
}

export async function listMediaWithVariants(ownerType: MediaOwnerType, ownerId: number): Promise<(MediaRow & { thumb_r2_key: string | null; og_r2_key: string | null })[]> {
  const { results } = await database()
    .prepare(
      `SELECT id, owner_type, owner_id, kind, r2_key, external_url, alt, position,
              width, height, byte_size, content_type, created_at, thumb_r2_key, og_r2_key
       FROM media
       WHERE owner_type = ? AND owner_id = ?
       ORDER BY position ASC, id ASC`,
    )
    .bind(ownerType, ownerId)
    .all<MediaRow & { thumb_r2_key: string | null; og_r2_key: string | null }>();
  return results;
}

export interface AdminProductListRow extends ProductWithCategoryRow {
  main_r2_key: string | null;
  main_thumb_r2_key: string | null;
  main_alt: string | null;
  image_count: number;
}

export async function listAdminProducts(): Promise<AdminProductListRow[]> {
  const { results } = await database()
    .prepare(
      `SELECT p.id, p.slug, p.name, p.description, p.category_id, p.price_kes,
              p.old_price_kes, p.og_r2_key, p.publish_state, p.publish_at, p.is_sample,
              p.created_at, p.updated_at,
              c.name AS category_name, c.slug AS category_slug,
              (
                SELECT m.r2_key FROM media m
                WHERE m.owner_type = 'product' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS main_r2_key,
              (
                SELECT m.thumb_r2_key FROM media m
                WHERE m.owner_type = 'product' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS main_thumb_r2_key,
              (
                SELECT m.alt FROM media m
                WHERE m.owner_type = 'product' AND m.owner_id = p.id AND m.kind = 'image'
                ORDER BY m.position ASC, m.id ASC LIMIT 1
              ) AS main_alt,
              (
                SELECT COUNT(*) FROM media m
                WHERE m.owner_type = 'product' AND m.owner_id = p.id AND m.kind = 'image'
              ) AS image_count
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ORDER BY p.updated_at DESC, p.id DESC`,
    )
    .all<AdminProductListRow>();
  return results;
}

export async function getProductById(id: number): Promise<ProductWithCategoryRow | null> {
  return await database()
    .prepare(
      `SELECT p.id, p.slug, p.name, p.description, p.category_id, p.price_kes,
              p.old_price_kes, p.og_r2_key, p.publish_state, p.publish_at, p.is_sample,
              p.created_at, p.updated_at,
              c.name AS category_name, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? LIMIT 1`,
    )
    .bind(id)
    .first<ProductWithCategoryRow>();
}

export async function productSlugExists(slug: string, excludeId?: number): Promise<boolean> {
  const row = excludeId
    ? await database()
        .prepare(`SELECT 1 AS found FROM products WHERE slug = ? AND id <> ? LIMIT 1`)
        .bind(slug, excludeId)
        .first<{ found: number }>()
    : await database()
        .prepare(`SELECT 1 AS found FROM products WHERE slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ found: number }>();
  return Boolean(row);
}

export interface ProductWriteInput {
  slug: string;
  name: string;
  description: string;
  category_id: number | null;
  price_kes: number;
  old_price_kes: number | null;
  publish_state: PublishState;
  publish_at: string | null;
}

export async function createProduct(input: ProductWriteInput): Promise<number> {
  const row = await database()
    .prepare(
      `INSERT INTO products (slug, name, description, category_id, price_kes, old_price_kes, publish_state, publish_at, is_sample)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
       RETURNING id`,
    )
    .bind(
      input.slug,
      input.name,
      input.description,
      input.category_id,
      input.price_kes,
      input.old_price_kes,
      input.publish_state,
      input.publish_at,
    )
    .first<{ id: number }>();
  if (!row) throw new Error('Could not save the product.');
  return row.id;
}

export async function updateProduct(id: number, input: Omit<ProductWriteInput, 'slug'>): Promise<boolean> {
  const result = await database()
    .prepare(
      `UPDATE products
       SET name = ?, description = ?, category_id = ?, price_kes = ?, old_price_kes = ?,
           publish_state = ?, publish_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .bind(
      input.name,
      input.description,
      input.category_id,
      input.price_kes,
      input.old_price_kes,
      input.publish_state,
      input.publish_at,
      id,
    )
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function deleteDraftProduct(id: number): Promise<boolean> {
  const db = database();
  await db.prepare(`DELETE FROM media WHERE owner_type = 'product' AND owner_id = ?`).bind(id).run();
  const result = await db
    .prepare(`DELETE FROM products WHERE id = ? AND publish_state = 'draft'`)
    .bind(id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function setProductOgImage(productId: number, ogR2Key: string | null): Promise<void> {
  await database()
    .prepare(`UPDATE products SET og_r2_key = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
    .bind(ogR2Key, productId)
    .run();
}

export async function getCategoryById(id: number): Promise<CategoryRow | null> {
  return await database()
    .prepare(`SELECT id, slug, name, description, position, is_sample, created_at, updated_at FROM categories WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<CategoryRow>();
}

export async function categorySlugExists(slug: string, excludeId?: number): Promise<boolean> {
  const row = excludeId
    ? await database().prepare(`SELECT 1 AS found FROM categories WHERE slug = ? AND id <> ? LIMIT 1`).bind(slug, excludeId).first<{ found: number }>()
    : await database().prepare(`SELECT 1 AS found FROM categories WHERE slug = ? LIMIT 1`).bind(slug).first<{ found: number }>();
  return Boolean(row);
}

export async function createCategory(name: string): Promise<number> {
  const base = name.trim();
  const slugBase = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'category';
  let slug = slugBase;
  for (let i = 2; i < 200 && await categorySlugExists(slug); i++) slug = `${slugBase}-${i}`;
  const row = await database()
    .prepare(`INSERT INTO categories (slug, name, description, position, is_sample) VALUES (?, ?, NULL, (SELECT COALESCE(MAX(position), -1) + 1 FROM categories), 0) RETURNING id`)
    .bind(slug, base)
    .first<{ id: number }>();
  if (!row) throw new Error('Could not save the category.');
  return row.id;
}

export async function updateCategoryName(id: number, name: string): Promise<boolean> {
  const result = await database().prepare(`UPDATE categories SET name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(name.trim(), id).run();
  return (result.meta.changes ?? 0) > 0;
}

export async function syncProductOgImageFromCover(productId: number): Promise<void> {
  const row = await database()
    .prepare(
      `SELECT og_r2_key FROM media
       WHERE owner_type = 'product' AND owner_id = ? AND kind = 'image'
       ORDER BY position ASC, id ASC LIMIT 1`
    )
    .bind(productId)
    .first<{ og_r2_key: string | null }>();
  await database()
    .prepare(`UPDATE products SET og_r2_key = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
    .bind(row?.og_r2_key ?? null, productId)
    .run();
}
