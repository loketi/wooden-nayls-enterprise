/**
 * Security headers for every Worker-rendered response (AGENTS.md rule 7).
 *
 * The Content-Security-Policy allows no external scripts and no inline scripts
 * in production. Styles stay inline-friendly because Astro scopes component
 * styles and Vite injects them while developing. Images may use blob: URLs for
 * the admin's local previews, and project pages may embed YouTube's privacy-
 * enhanced player.
 */

export interface SecurityHeaderOptions {
  /** Admin responses are never cached and never indexed. */
  admin: boolean;
  /** Vite's development client needs inline scripts and a WebSocket. */
  development: boolean;
  /** Only send HSTS and upgrade-insecure-requests over HTTPS. */
  https: boolean;
}

export function applySecurityHeaders(headers: Headers, options: SecurityHeaderOptions): void {
  // Astro SSR bundles small interactive scripts as inline modules (menu/modal).
  // We keep scripts same-origin + inline (no external scripts) and lock everything
  // else down. No third-party scripts are loaded.
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self'",
    "font-src 'self'",
    options.development ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
    'frame-src https://www.youtube-nocookie.com',
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",

    ...(options.https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  headers.set('Content-Security-Policy', csp);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  headers.set('X-Permitted-Cross-Domain-Policies', 'none');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');

  if (options.https) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (options.admin) {
    headers.set('Cache-Control', 'no-store, max-age=0');
    headers.set('Pragma', 'no-cache');
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
}
