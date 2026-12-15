import type { APIRoute } from 'astro';
import { listPublicProducts, listPublicProjects } from '../lib/db';

export const prerender = false;

function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function url(loc: string, lastmod?: string): string {
  return `<url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}</url>`;
}

export const GET: APIRoute = async ({ site, url: reqUrl }) => {
  const origin = (site?.origin ?? reqUrl.origin).replace(/\/$/, '');
  const now = new Date();

  const [projects, products] = await Promise.all([
    listPublicProjects({ now }),
    listPublicProducts({ now }),
  ]);

  const staticPaths = ['/', '/about/', '/services/', '/projects/', '/catalog/', '/gallery/', '/contact/'];
  const parts: string[] = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>');
  parts.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  for (const p of staticPaths) parts.push(url(`${origin}${p}`));
  for (const p of projects) parts.push(url(`${origin}/projects/${p.slug}/`, p.updated_at?.slice(0, 10)));
  for (const p of products) {
    parts.push(url(`${origin}/p/${p.slug}/`, p.updated_at?.slice(0, 10)));
  }
  parts.push('</urlset>');

  return new Response(parts.join(''), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
