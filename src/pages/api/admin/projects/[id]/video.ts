import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { getProjectById, insertMedia, nextMediaPosition } from '../../../../../lib/db';
import { fail, ok, parseId } from '../../../../../lib/admin-api';
import { mediaAltSchema, firstIssue } from '../../../../../lib/admin-schema';
import { looksLikeMp4, randomVideoKey } from '../../../../../lib/admin-media';
import { videoMaxMb } from '../../../../../lib/admin';

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const projectId = parseId(params.id);
  if (!projectId) return fail('Project not found.', 404);
  const project = await getProjectById(projectId);
  if (!project) return fail('Project not found.', 404);

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return fail('The video could not be read. Please try again.');
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('The video could not be read. Please try again.');
  }

  const altResult = mediaAltSchema.safeParse(form.get('alt'));
  if (!altResult.success) return fail(firstIssue(altResult.error), 400);

  const file = form.get('file');
  if (!(file instanceof File)) return fail('Please choose a video to upload.');

  const maxMb = videoMaxMb((env as unknown as Record<string, unknown>).ADMIN_VIDEO_MAX_MB ?? undefined);
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size <= 0) return fail('The video file looks empty. Please choose it again.');
  if (file.size > maxBytes) {
    return fail(`This video is too large. The maximum size is ${maxMb} MB. You can use a YouTube link instead.`, 413);
  }

  const declaredType = (file.type || '').toLowerCase();
  if (declaredType && declaredType !== 'video/mp4') {
    return fail('Please choose an MP4 video.');
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLikeMp4(bytes)) {
    return fail('This file does not look like a real MP4 video. Please choose a different file.');
  }

  const bucket = env.MEDIA;
  if (!bucket) return fail('Video storage is not ready yet. Please try again later.', 503);

  const key = randomVideoKey(projectId);
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=31536000, immutable' },
  });

  const position = await nextMediaPosition('project', projectId);
  const id = await insertMedia({
    owner_type: 'project',
    owner_id: projectId,
    kind: 'video',
    r2_key: key,
    external_url: null,
    alt: altResult.data,
    position,
    width: null,
    height: null,
    byte_size: bytes.byteLength,
    content_type: 'video/mp4',
  });

  return ok({ id, key });
};
