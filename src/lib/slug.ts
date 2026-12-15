/**
 * Slug generation for projects and products.
 *
 * Slugs are created once, when an item is first saved, and never changed, so
 * existing links and WhatsApp share previews keep working (AGENTS.md section 5).
 */

/** Lowercase, ASCII, hyphen-separated slug. Falls back to "item" when empty. */
export function slugify(value: string, fallback = 'item'): string {
  const slug = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');

  return slug || fallback;
}

/**
 * The first candidate is the base slug, then `-2`, `-3` and so on. The caller
 * checks the database between attempts.
 */
export function slugCandidate(base: string, attempt: number): string {
  return attempt <= 1 ? base : `${base}-${attempt}`;
}
