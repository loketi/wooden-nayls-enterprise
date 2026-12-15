/**
 * Public media route: /media/<r2-key>
 *
 * R2 is private; this Worker route is the only public way to read an object.
 * Keys are generated randomly on upload, but the route still validates the key
 * shape and the file extension, and derives the Content-Type from the extension
 * rather than trusting arbitrary object metadata. Everything here is immutable
 * because uploads get a new key instead of being overwritten.
 */

import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
};

const SAFE_KEY = /^[A-Za-z0-9_-][A-Za-z0-9/_.-]*$/;

function isSafeKey(key: string): boolean {
  if (!SAFE_KEY.test(key)) return false;
  return key
    .split('/')
    .every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

function contentTypeForKey(key: string): string | null {
  const extension = key.slice(key.lastIndexOf('.') + 1).toLowerCase();
  return CONTENT_TYPES[extension] ?? null;
}

function notFound(): Response {
  return new Response('Not found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const GET = (async ({ params, request }) => {
  const key = params.key;
  if (!key || !isSafeKey(key)) return notFound();

  const contentType = contentTypeForKey(key);
  if (!contentType) return notFound();

  if (!env.MEDIA) {
    throw new Error('The R2 binding "MEDIA" is not configured for this environment.');
  }

  const object = await env.MEDIA.get(key);
  if (!object) return notFound();

  const headers = new Headers({
    'Content-Type': contentType,
    'Content-Length': String(object.size),
    'Cache-Control': IMMUTABLE_CACHE,
    'ETag': object.httpEtag,
    'X-Content-Type-Options': 'nosniff',
  });

  const ifNoneMatch = request.headers.get('if-none-match');
  if (ifNoneMatch && ifNoneMatch.split(',').some((tag) => tag.trim() === object.httpEtag)) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(object.body, { status: 200, headers });
}) satisfies APIRoute;
