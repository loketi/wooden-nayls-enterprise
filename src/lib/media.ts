/**
 * Helpers for media URLs and display text.
 *
 * R2 objects are private and are only readable through the Worker route in
 * src/pages/media/[...key].ts, so every stored key becomes `/media/<key>`.
 */

/** Public URL for an R2 object key, with each segment URL-encoded. */
export function mediaUrl(r2Key: string): string {
  const path = r2Key
    .split('/')
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  return `/media/${path}`;
}

/** Trim plain text to a whole word near `max`, with an ellipsis when cut. */
export function excerpt(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;

  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(' ');
  const end = lastSpace > 0 ? lastSpace : max;

  return `${cut.slice(0, end).trimEnd()}…`;
}

/**
 * Convert a YouTube watch, share, shorts or embed URL into a privacy-enhanced
 * embed URL. Returns null for anything that is not a recognisable video URL.
 */
export function youtubeEmbedUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  let id = '';
  if (parsed.hostname === 'youtu.be') {
    id = parsed.pathname.slice(1);
  } else if (
    parsed.hostname === 'youtube.com' ||
    parsed.hostname.endsWith('.youtube.com')
  ) {
    if (parsed.pathname === '/watch') {
      id = parsed.searchParams.get('v') ?? '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      id = parsed.pathname.slice('/embed/'.length);
    } else if (parsed.pathname.startsWith('/shorts/')) {
      id = parsed.pathname.slice('/shorts/'.length);
    }
  }

  id = id.split(/[/?#]/)[0] ?? '';
  if (!/^[\w-]{11}$/.test(id)) return null;

  return `https://www.youtube-nocookie.com/embed/${id}`;
}

/** Split admin-entered plain text into paragraphs on blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}
