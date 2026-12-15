/**
 * Upload helpers for the admin media flow.
 *
 * The browser has already produced WebP/JPEG derivatives, so the Worker only
 * has to check what it was given: the magic bytes, the declared size and the
 * random key. Filenames from the browser are never used in R2 keys.
 */

export const MAX_MAIN_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_THUMB_IMAGE_BYTES = 512 * 1024;
export const MAX_OG_IMAGE_BYTES = 300 * 1024;
export const MAX_VIDEO_PART_BYTES = 12 * 1024 * 1024;
export const VIDEO_PART_SIZE_BYTES = 8 * 1024 * 1024;

export type SniffedImageType = 'image/webp' | 'image/jpeg' | 'image/png';

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

/** Identify an image from its first bytes, not from the filename or MIME type. */
export function sniffImageType(bytes: Uint8Array): SniffedImageType | null {
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= png.length && png.every((byte, index) => bytes[index] === byte)) {
    return 'image/png';
  }

  return null;
}

/**
 * Accept the common MP4 beginning boxes. ffmpeg writes `ftyp`, but a valid
 * fragmented MP4 can begin with `moov`, `mdat`, `free`, `skip` or `wide`.
 */
export function looksLikeMp4(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const box = ascii(bytes, 4, 4);
  return ['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide'].includes(box);
}

export function randomImageKeyBase(ownerType: 'project' | 'product', ownerId: number): string {
  const folder = ownerType === 'project' ? 'projects' : 'products';
  return `${folder}/${ownerId}/${crypto.randomUUID()}`;
}

export function randomVideoKey(ownerId: number): string {
  return `projects/${ownerId}/videos/${crypto.randomUUID()}.mp4`;
}

export const VIDEO_KEY_PATTERN =
  /^projects\/([1-9]\d*)\/videos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$/;

/** Read the owner id embedded in a generated video key. */
export function ownerIdFromVideoKey(key: string): number | null {
  const match = VIDEO_KEY_PATTERN.exec(key);
  if (!match?.[1]) return null;
  return Number(match[1]);
}

/** Every R2 key stored for a media row, for cleanup after removal. */
export function mediaObjectKeys(row: {
  r2_key: string | null;
  thumb_r2_key: string | null;
  og_r2_key: string | null;
}): string[] {
  return [row.r2_key, row.thumb_r2_key, row.og_r2_key].filter(
    (key): key is string => typeof key === 'string' && key.length > 0,
  );
}

/** Format a byte count for the upload UI. */
export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
