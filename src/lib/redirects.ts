/**
 * Old-site URL redirects (301).
 *
 * The developer will supply the real old URL list. Add entries here as:
 *   ['/old-path/', '/new-path/']
 *
 * Keys are matched by pathname (case-insensitive) with/without trailing slash.
 * Values must be site-relative paths (starting with /).
 */
export const LEGACY_REDIRECTS: ReadonlyArray<[string, string]> = [
  // TODO: replace with the real old-site URL list from the developer.
  // Example:
  // ['/old-about.html', '/about/'],
];

function normalizePath(pathname: string): string {
  let p = pathname.trim();
  if (!p.startsWith('/')) p = `/${p}`;
  // collapse multiple slashes
  p = p.replace(/\/{2,}/g, '/');
  // keep root as /
  if (p !== '/' && p.endsWith('/')) p = p.slice(0, -1);
  return p.toLowerCase();
}

const REDIRECT_MAP = new Map<string, string>(
  LEGACY_REDIRECTS.map(([from, to]) => [normalizePath(from), to]),
);

export function resolveLegacyRedirect(pathname: string): string | null {
  return REDIRECT_MAP.get(normalizePath(pathname)) ?? null;
}
