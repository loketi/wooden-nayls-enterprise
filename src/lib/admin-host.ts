/** Deployed Workers and their version previews use a workers.dev hostname. */
export function isWorkersDevHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === 'workers.dev' || host.endsWith('.workers.dev');
}

export type AdminHostEnvironment = 'demo' | 'production';

/** Extract a normalised hostname (lowercase, no port) from SITE_URL. */
export function siteUrlHostname(siteUrl: string | undefined): string | null {
  if (!siteUrl) return null;
  try {
    const host = new URL(siteUrl).hostname.trim().toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Decide whether admin access should be blocked for this host/environment.
 *
 * - demo: admin works only on the exact SITE_URL host (case-insensitive, port
 *   ignored). Version/preview hosts stay blocked because they do not match.
 * - production: admin works only on the SITE_URL host, and any workers.dev or
 *   preview host is blocked.
 *
 * Returns a short reason when blocked, or null when the host is allowed.
 */
export function adminHostBlockedReason(
  hostname: string,
  environment: AdminHostEnvironment,
  siteUrl: string | undefined,
): string | null {
  const requestHost = hostname.trim().toLowerCase();
  const allowedHost = siteUrlHostname(siteUrl);

  if (environment === 'production' && isWorkersDevHostname(requestHost)) {
    return 'workers-dev-host';
  }

  if (!allowedHost || requestHost !== allowedHost) {
    return 'host-not-allowed';
  }

  return null;
}
