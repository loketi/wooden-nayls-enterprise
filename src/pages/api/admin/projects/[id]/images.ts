import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { getProjectById, insertMedia, nextMediaPosition } from '../../../../../lib/db';
import { fail, ok, parseId } from '../../../../../lib/admin-api';
import { imageMetaSchema, firstIssue } from '../../../../../lib/admin-schema';
import { MAX_MAIN_IMAGE_BYTES, MAX_THUMB_IMAGE_BYTES, sniffImageType, randomImageKeyBase } from '../../../../../lib/admin-media';

export const prerender = false;

function bad(message: string, status = 400) {
  return fail(message, status);
}

export const POST: APIRoute = async ({ params, request }) => {
  const projectId = parseId(params.id);
  if (!projectId) return bad('Project not found.', 404);

  const project = await getProjectById(projectId);
  if (!project) return bad('Project not found.', 404);

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return bad('The photo could not be read. Please try again.');
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return bad('The photo could not be read. Please try again.');
  }

  const meta = imageMetaSchema.safeParse({
    ownerId: projectId,
    alt: form.get('alt'),
    width: form.get('width'),
    height: form.get('height'),
  });
  if (!meta.success) return bad(firstIssue(meta.error), 400);

  const file = form.get('file');
  const thumb = form.get('thumb');
  if (!(file instanceof File) || !(thumb instanceof File)) {
    return bad('Please choose a photo to upload.');
  }
  if (file.size <= 0 || file.size > MAX_MAIN_IMAGE_BYTES) {
    return bad('The photo is too large to upload. Please choose a smaller photo.');
  }
  if (thumb.size <= 0 || thumb.size > MAX_THUMB_IMAGE_BYTES) {
    return bad('The photo preview could not be prepared. Please try again.');
  }

  const fileBytes = new Uint8Array(await file.arrayBuffer());
  const thumbBytes = new Uint8Array(await thumb.arrayBuffer());
  const fileType = sniffImageType(fileBytes);
  const thumbType = sniffImageType(thumbBytes);
  if (fileType !== 'image/webp' || thumbType !== 'image/webp') {
    return bad('The photo format was not accepted. Please choose a JPG, PNG or WebP photo.');
  }

  const bucket = env.MEDIA;
  if (!bucket) return bad('Photo storage is not ready yet. Please try again later.', 503);

  const base = randomImageKeyBase('project', projectId);
  const r2Key = `${base}-main.webp`;
  const thumbKey = `${base}-thumb.webp`;

  await bucket.put(r2Key, fileBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
  });
  await bucket.put(thumbKey, thumbBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
  });

  const position = await nextMediaPosition('project', projectId);
  const mediaId = await insertMedia({
    owner_type: 'project',
    owner_id: projectId,
    kind: 'image',
    r2_key: r2Key,
    external_url: null,
    alt: meta.data.alt,
    position,
    width: meta.data.width,
    height: meta.data.height,
    byte_size: fileBytes.byteLength,
    content_type: 'image/webp',
    thumb_r2_key: thumbKey,
    og_r2_key: null,
  });

  return ok({ id: mediaId, r2_key: r2Key, thumb_r2_key: thumbKey });
};
