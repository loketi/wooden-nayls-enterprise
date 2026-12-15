import type { APIRoute } from 'astro';

import { getProjectById, insertMedia, nextMediaPosition } from '../../../../../lib/db';
import { fail, ok, parseId, readJson } from '../../../../../lib/admin-api';
import { youtubeInputSchema } from '../../../../../lib/admin-schema';
import { youtubeEmbedUrl } from '../../../../../lib/media';

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const projectId = parseId(params.id);
  if (!projectId) return fail('Project not found.', 404);
  const project = await getProjectById(projectId);
  if (!project) return fail('Project not found.', 404);

  const body = await readJson(request, youtubeInputSchema);
  if (!body.ok) return body.response;
  if (body.data.ownerId !== projectId) return fail('Project not found.', 404);

  const embed = youtubeEmbedUrl(body.data.url);
  if (!embed) return fail('That does not look like a YouTube video link.', 400);

  const position = await nextMediaPosition('project', projectId);
  const id = await insertMedia({
    owner_type: 'project',
    owner_id: projectId,
    kind: 'youtube',
    r2_key: null,
    external_url: embed,
    alt: body.data.alt,
    position,
    width: null,
    height: null,
    byte_size: null,
    content_type: null,
  });

  return ok({ id, url: embed });
};
