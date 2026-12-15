/**
 * Shared admin rules: which paths need Access, how a mutation proves it came
 * from the admin pages, and how a publish button maps to a publish state.
 */

import { nairobiInputToUtc } from './time';
import type { PublishState } from './visibility';

/** Header the admin client sends on every state-changing request. */
export const ADMIN_REQUEST_HEADER = 'x-wooden-nayls-admin';

export type PublishIntent = 'keep' | 'draft' | 'publish' | 'schedule' | 'archive';

export interface PublishDecision {
  publish_state: PublishState;
  publish_at: string | null;
}

export type PublishResolution =
  | { ok: true; decision: PublishDecision }
  | { ok: false; message: string };

/** Both the HTML pages and the JSON API live under the protected prefixes. */
export function isAdminPath(pathname: string): boolean {
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/api/admin' ||
    pathname.startsWith('/api/admin/')
  );
}

export function isAdminApiPath(pathname: string): boolean {
  return pathname === '/api/admin' || pathname.startsWith('/api/admin/');
}

/** Local addresses where the APP_ENV=dev bypass is allowed. */
export function isLocalHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost')
  );
}

/** Deployed Workers and their version previews use a workers.dev hostname. */
export function isWorkersDevHostname(hostname: string): boolean {
  return hostname === 'workers.dev' || hostname.endsWith('.workers.dev');
}

/**
 * Return a friendly reason when a state-changing admin request is not a
 * same-origin request from our own admin JavaScript, or null when it is safe.
 *
 * The custom header cannot be added by a cross-site form, and the Origin and
 * Sec-Fetch-Site checks close the remaining CSRF routes. GET requests are never
 * accepted for mutations because the route handlers do not export GET.
 */
export function adminMutationProblem(request: Request): string | null {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
    return 'This action must be submitted from the admin pages.';
  }

  if (request.headers.get(ADMIN_REQUEST_HEADER) !== '1') {
    return 'This action must come from the admin pages. Please reload and try again.';
  }

  const origin = request.headers.get('origin');
  const requestOrigin = new URL(request.url).origin;
  const sameSite = request.headers.get('sec-fetch-site') === 'same-origin';

  if (!(origin === requestOrigin || (!origin && sameSite))) {
    return 'This action was sent from another website. Please reload the admin page and try again.';
  }

  const contentType = request.headers.get('content-type') ?? '';
  const allowedType = /^(?:application\/json|multipart\/form-data|application\/octet-stream)\b/i;
  if (request.method !== 'DELETE' && !allowedType.test(contentType)) {
    return 'The admin pages sent an unexpected request. Please reload and try again.';
  }

  return null;
}

/**
 * Turn a button intent into the state and UTC timestamp stored in D1.
 *
 * `keep` preserves the current state when editing. On a new item it behaves
 * like a draft. Scheduled items always store an ISO UTC timestamp converted
 * from the Nairobi time the owner chose.
 */
export function resolvePublishIntent(
  intent: PublishIntent,
  current: PublishDecision | null,
  nairobiPublishAt = '',
): PublishResolution {
  switch (intent) {
    case 'keep':
      return {
        ok: true,
        decision: current ?? { publish_state: 'draft', publish_at: null },
      };
    case 'draft':
      return { ok: true, decision: { publish_state: 'draft', publish_at: null } };
    case 'publish':
      return { ok: true, decision: { publish_state: 'published', publish_at: null } };
    case 'archive':
      return { ok: true, decision: { publish_state: 'archived', publish_at: null } };
    case 'schedule': {
      const publishAt = nairobiInputToUtc(nairobiPublishAt);
      if (!publishAt) {
        return {
          ok: false,
          message: 'Choose a valid date and time for the schedule.',
        };
      }
      return {
        ok: true,
        decision: { publish_state: 'scheduled', publish_at: publishAt },
      };
    }
    default:
      return { ok: false, message: 'Choose what to do with this item.' };
  }
}

/** Parse the configurable video limit, defaulting to 100 MB. */
export function videoMaxMb(raw: unknown): number {
  const parsed =
    typeof raw === 'number' ? raw : Number.parseInt(typeof raw === 'string' ? raw : '', 10);

  if (!Number.isFinite(parsed) || parsed < 1) return 100;
  return Math.min(Math.floor(parsed), 500);
}
