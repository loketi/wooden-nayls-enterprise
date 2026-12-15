import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { deleteDraftProject, getProjectById, listMedia, updateProject } from '../../../../lib/db';
import { fail, ok, parseId, readJson } from '../../../../lib/admin-api';
import { projectInputSchema } from '../../../../lib/admin-schema';
import { resolvePublishIntent } from '../../../../lib/admin';
import { mediaObjectKeys } from '../../../../lib/admin-media';

export const prerender = false;

export const PUT: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return fail('Project not found.', 404);

  const existing = await getProjectById(id);
  if (!existing) return fail('Project not found.', 404);

  const body = await readJson(request, projectInputSchema);
  if (!body.ok) return body.response;
  const input = body.data;

  const publish = resolvePublishIntent(
    input.intent,
    { publish_state: existing.publish_state, publish_at: existing.publish_at },
    input.publishAt,
  );
  if (!publish.ok) return fail(publish.message, 400);

  const updated = await updateProject(id, {
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim() || null,
    progress_status: input.progressStatus,
    publish_state: publish.decision.publish_state,
    publish_at: publish.decision.publish_at,
  });

  if (!updated) return fail('Project not found.', 404);
  return ok({ id });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return fail('Project not found.', 404);

  const existing = await getProjectById(id);
  if (!existing) return fail('Project not found.', 404);
  if (existing.publish_state !== 'draft') {
    return fail('Only draft projects can be deleted. You can archive this project instead.', 400);
  }

  const media = await listMedia('project', id);
  const keys = media.flatMap((row) => mediaObjectKeys(row));
  const bucket = env.MEDIA;
  if (keys.length > 0 && bucket) {
    await bucket.delete(keys);
  }

  const deleted = await deleteDraftProject(id);
  if (!deleted) return fail('This project could not be deleted.', 400);
  return ok({ id });
};
