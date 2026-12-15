import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { deleteMediaRow, getMediaById, makeMediaCover, syncProductOgImageFromCover, updateMediaAlt } from '../../../../lib/db';
import { fail, ok, parseId, readJson } from '../../../../lib/admin-api';
import { mediaUpdateSchema } from '../../../../lib/admin-schema';
import { mediaObjectKeys } from '../../../../lib/admin-media';

export const prerender = false;

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return fail('Photo or video not found.', 404);
  const media = await getMediaById(id);
  if (!media) return fail('Photo or video not found.', 404);

  const body = await readJson(request, mediaUpdateSchema);
  if (!body.ok) return body.response;

  if (body.data.alt !== undefined) {
    await updateMediaAlt(id, body.data.alt);
  }
  if (body.data.action === 'make-cover') {
    if (media.kind !== 'image') return fail('Only a photo can be the main cover photo.', 400);
    await makeMediaCover(id, media.owner_type, media.owner_id);
    if (media.owner_type === 'product') {
      await syncProductOgImageFromCover(media.owner_id);
    }
  }
  return ok({ id });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return fail('Photo or video not found.', 404);
  const media = await getMediaById(id);
  if (!media) return fail('Photo or video not found.', 404);

  const keys = mediaObjectKeys(media);
  const bucket = env.MEDIA;
  if (keys.length > 0 && bucket) {
    // Best effort cleanup; DB row removal is the source of truth for visibility.
    await bucket.delete(keys);
  }
  await deleteMediaRow(id);
  if (media.owner_type === 'product' && media.kind === 'image') {
    await syncProductOgImageFromCover(media.owner_id);
  }
  return ok({ id });
};
