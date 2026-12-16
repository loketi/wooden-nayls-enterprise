/**
 * Worker middleware.
 *
 * Security rules (AGENTS.md):
 *   1. /admin/* and /api/admin/* are protected by Cloudflare Access at the
 *      edge AND the Access JWT is verified here on every request.
 *   2. The workers.dev/preview URL must not expose the admin on production.
 *   3/6. Admin mutations are same-origin + custom-header checked; input is
 *      validated by route schemas.
 *   7. Security headers are applied to every response.
 *   9. Public endpoints are documented for rate limiting; admin responses are
 *      never cached (set in applySecurityHeaders).
 */

import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';

import {
  accessLogoutUrl,
  normalizeAccessConfig,
  verifyAccessJwt,
  type AccessIdentity,
} from './lib/access';
import { adminHostBlockedReason, adminMutationProblem, isAdminApiPath, isAdminPath, isLocalHostname } from './lib/admin';
import { resolveLegacyRedirect } from './lib/redirects';
import { applySecurityHeaders } from './lib/security';

type AppEnv = 'dev' | 'demo' | 'production';

function readEnv(name: keyof Env | string): string | undefined {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function appEnv(): AppEnv {
  const value = readEnv('APP_ENV');
  if (value === 'production' || value === 'demo' || value === 'dev') return value;
  return import.meta.env.DEV ? 'dev' : 'production';
}

function isDevBypassEnabled(url: URL, environment: AppEnv): boolean {
  // CLEARLY MARKED LOCAL-DEVELOPMENT BYPASS.
  // This bypass exists only for local development so the owner UI can be built
  // without a live Cloudflare Access tunnel. It is disabled outside APP_ENV=dev
  // and only allowed on localhost/loopback hostnames.
  return environment === 'dev' && isLocalHostname(url.hostname);
}

function htmlResponse(title: string, message: string, status: number, extra?: string): Response {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;padding:2rem;background:#f4f8fa;color:#1a1a1a;line-height:1.5}
    main{max-width:42rem;margin:0 auto;background:#fff;border:1px solid #e6ecef;border-radius:16px;padding:1.5rem}
    h1{margin:0 0 .75rem;font-size:1.5rem;color:#065b87} p{margin:.75rem 0} a{color:#065b87}
    code{background:#f4f8fa;padding:.1rem .3rem;border-radius:4px}
  </style></head><body><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>${extra ?? ''}</main></body></html>`;
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ ok: false, message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function deniedResponse(request: Request, title: string, message: string, status: number, extra?: string): Response {
  if (isAdminApiPath(new URL(request.url).pathname)) return jsonError(message, status);
  return htmlResponse(title, message, status, extra);
}

async function authenticateAdmin(request: Request, url: URL, environment: AppEnv): Promise<
  | { ok: true; identity: AccessIdentity }
  | { ok: false; response: Response }
> {
  // Admin host policy:
  // - demo: admin works only on the exact SITE_URL host (case-insensitive, port
  //   ignored). Version/preview hosts do not match and stay blocked.
  // - production: admin works only on the SITE_URL host, and any workers.dev or
  //   preview host is blocked. (Rule 2 / AGENTS.md.)
  if (environment === 'demo' || environment === 'production') {
    const blocked = adminHostBlockedReason(url.hostname, environment, readEnv('SITE_URL'));
    if (blocked) {
      return {
        ok: false,
        response: deniedResponse(
          request,
          'Admin not available here',
          'The admin area is not available on this preview address. Please use the main website address.',
          403,
        ),
      };
    }
  }

  if (isDevBypassEnabled(url, environment)) {
    return {
      ok: true,
      identity: { email: 'owner@local.test', subject: 'local-dev-bypass', expiresAt: 0 },
    };
  }

  const config = normalizeAccessConfig(readEnv('ACCESS_TEAM_DOMAIN'), readEnv('ACCESS_AUD'));
  if (!config) {
    const message =
      environment === 'production'
        ? 'The admin sign-in is not set up yet. Please contact the website developer.'
        : 'Admin sign-in is not configured. Set ACCESS_TEAM_DOMAIN and ACCESS_AUD for this environment.';
    return { ok: false, response: deniedResponse(request, 'Admin sign-in not ready', message, 503) };
  }

  const jwt = request.headers.get('cf-access-jwt-assertion')?.trim();
  if (!jwt) {
    return {
      ok: false,
      response: deniedResponse(
        request,
        'Sign-in required',
        'Please sign in through Cloudflare Access to open the admin area.',
        401,
      ),
    };
  }

  const result = await verifyAccessJwt(jwt, config);
  if (!result.ok) {
    console.warn('[admin-auth] rejected', { path: url.pathname, reason: result.reason });
    const logout = accessLogoutUrl(config.teamDomain);
    const extra = isAdminApiPath(url.pathname)
      ? undefined
      : `<p><a href="${escapeHtml(logout)}">Sign in again</a></p>`;
    return {
      ok: false,
      response: deniedResponse(
        request,
        'Sign-in check failed',
        'Your sign-in could not be confirmed. Please sign in again.',
        403,
        extra,
      ),
    };
  }

  return { ok: true, identity: result.identity };
}

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const environment = appEnv();
  const admin = isAdminPath(url.pathname);

  // Legacy old-site URL redirects (301). Configure list in src/lib/redirects.ts.
  if (!admin && (context.request.method === 'GET' || context.request.method === 'HEAD')) {
    const target = resolveLegacyRedirect(url.pathname);
    if (target && target !== url.pathname) {
      const location = new URL(target + url.search, url.origin).toString();
      const redirect = Response.redirect(location, 301);
      applySecurityHeaders(redirect.headers, { admin: false, development: import.meta.env.DEV, https: url.protocol === 'https:' });
      return redirect;
    }
  }

  if (admin) {
    const auth = await authenticateAdmin(context.request, url, environment);
    if (!auth.ok) {
      applySecurityHeaders(auth.response.headers, {
        admin: true,
        development: import.meta.env.DEV,
        https: url.protocol === 'https:',
      });
      return auth.response;
    }
    context.locals.admin = auth.identity;

    const method = context.request.method.toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const problem = adminMutationProblem(context.request);
      if (problem) {
        const response = isAdminApiPath(url.pathname)
          ? jsonError(problem, 403)
          : htmlResponse('Action not allowed', problem, 403);
        applySecurityHeaders(response.headers, {
          admin: true,
          development: import.meta.env.DEV,
          https: url.protocol === 'https:',
        });
        return response;
      }
    }
  }

  const response = await next();
  applySecurityHeaders(response.headers, {
    admin,
    development: import.meta.env.DEV,
    https: url.protocol === 'https:',
  });
  return response;
});
