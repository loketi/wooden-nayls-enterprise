import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { getProductById, insertMedia, nextMediaPosition, syncProductOgImageFromCover } from '../../../../../lib/db';
import { fail, ok, parseId } from '../../../../../lib/admin-api';
import { imageMetaSchema, firstIssue } from '../../../../../lib/admin-schema';
import { MAX_MAIN_IMAGE_BYTES, MAX_OG_IMAGE_BYTES, MAX_THUMB_IMAGE_BYTES, sniffImageType, randomImageKeyBase } from '../../../../../lib/admin-media';

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const productId = parseId(params.id);
  if (!productId) return fail('Product not found.', 404);

  const product = await getProductById(productId);
  if (!product) return fail('Product not found.', 404);

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return fail('The photo could not be read. Please try again.');
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('The photo could not be read. Please try again.');
  }

  const meta = imageMetaSchema.safeParse({
    ownerId: productId,
    alt: form.get('alt'),
    width: form.get('width'),
    height: form.get('height'),
  });
  if (!meta.success) return fail(firstIssue(meta.error), 400);

  const file = form.get('file');
  const thumb = form.get('thumb');
  const og = form.get('og');
  if (!(file instanceof File) || !(thumb instanceof File) || !(og instanceof File)) {
    return fail('Please choose a photo to upload.');
  }
  if (file.size <= 0 || file.size > MAX_MAIN_IMAGE_BYTES) {
    return fail('The photo is too large to upload. Please choose a smaller photo.');
  }
  if (thumb.size <= 0 || thumb.size > MAX_THUMB_IMAGE_BYTES) {
    return fail('The photo preview could not be prepared. Please try again.');
  }
  if (og.size <= 0 || og.size > MAX_OG_IMAGE_BYTES) {
    return fail('The share image could not be prepared. Please try again.');
  }

  const fileBytes = new Uint8Array(await file.arrayBuffer());
  const thumbBytes = new Uint8Array(await thumb.arrayBuffer());
  const ogBytes = new Uint8Array(await og.arrayBuffer());
  const fileType = sniffImageType(fileBytes);
  const thumbType = sniffImageType(thumbBytes);
  const ogType = sniffImageType(ogBytes);
  if (fileType !== 'image/webp' || thumbType !== 'image/webp') {
    return fail('The photo format was not accepted. Please choose a JPG, PNG or WebP photo.');
  }
  if (ogType !== 'image/jpeg') {
    return fail('The share image could not be prepared. Please try again.');
  }

  const bucket = env.MEDIA;
  if (!bucket) return fail('Photo storage is not ready yet. Please try again later.', 503);

  const base = randomImageKeyBase('product', productId); // keep product keys under products/
  const r2Key = `${base}-main.webp`;
  const thumbKey = `${base}-thumb.webp`;
  const ogKey = `${base}-og.jpg`;

  await bucket.put(r2Key, fileBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
  });
  await bucket.put(thumbKey, thumbBytes, {
    httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' },
  });
  await bucket.put(ogKey, ogBytes, {
    httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' },
  });

  const position = await nextMediaPosition('product', productId);
  const mediaId = await insertMedia({
    owner_type: 'product',
    owner_id: productId,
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
    og_r2_key: ogKey,
  });

  // If this is/ becomes the cover (position 0 / first image), sync OG.
  await syncProductOgImageFromCover(productId);

  return ok({ id: mediaId, r2_key: r2Key, thumb_r2_key: thumbKey, og_r2_key: ogKey });
};
