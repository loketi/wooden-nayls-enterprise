/**
 * The single source of truth for public visibility.
 *
 * AGENTS.md section 5: projects and products are public when
 *   * publish_state = 'published', or
 *   * publish_state = 'scheduled' AND publish_at <= now.
 * Drafts and archived items are never public. There is no cron job or rebuild:
 * a scheduled item becomes visible as soon as its publish_at time has passed.
 *
 * Both the public queries and the admin preview must call this function rather
 * than repeating the rule. Tests live in tests/visibility.test.ts.
 */

export const PUBLISH_STATES = ['draft', 'scheduled', 'published', 'archived'] as const;
export type PublishState = (typeof PUBLISH_STATES)[number];

export const PROGRESS_STATUSES = ['upcoming', 'in_progress', 'completed'] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

/** The fields every publishable row (project or product) must have. */
export interface Publishable {
  publish_state: PublishState;
  /** UTC ISO timestamp entered as Africa/Nairobi time in the admin area. */
  publish_at: string | null;
}

/** ISO 8601 UTC timestamps only (the format stored by the admin area). */
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/**
 * Parse an ISO UTC timestamp and return epoch milliseconds, or null when the
 * value is missing or not a valid UTC date. A malformed or timezone-less
 * scheduled date must fail closed rather than being read as local time.
 */
export function parsePublishAt(value: string | null | undefined): number | null {
  if (!value || !ISO_UTC.test(value)) return null;
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? null : timestamp;
}

/** Convert a Date or epoch-millisecond value to epoch milliseconds. */
function nowInMilliseconds(now: Date | number): number {
  return typeof now === 'number' ? now : now.getTime();
}

/**
 * Whether an item is visible on the public site at `now` (defaults to this
 * request's current time). Invalid or missing scheduled dates are not public.
 */
export function isPubliclyVisible(item: Publishable, now: Date | number = Date.now()): boolean {
  switch (item.publish_state) {
    case 'published':
      return true;
    case 'scheduled': {
      const publishAt = parsePublishAt(item.publish_at);
      return publishAt !== null && publishAt <= nowInMilliseconds(now);
    }
    case 'draft':
    case 'archived':
      return false;
    default:
      // Unknown states (for example from an older row) fail closed.
      return false;
  }
}

/** Filter a row set with the same rule, used by public list queries. */
export function filterPubliclyVisible<T extends Publishable>(
  items: readonly T[],
  now: Date | number = Date.now(),
): T[] {
  return items.filter((item) => isPubliclyVisible(item, now));
}
