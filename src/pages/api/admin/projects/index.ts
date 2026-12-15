import type { APIRoute } from 'astro';

import { createProject, projectSlugExists } from '../../../../lib/db';
import { fail, ok, readJson } from '../../../../lib/admin-api';
import { projectInputSchema } from '../../../../lib/admin-schema';
import { resolvePublishIntent } from '../../../../lib/admin';
import { slugify, slugCandidate } from '../../../../lib/slug';

export const prerender = false;

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title, 'project');
  for (let attempt = 1; attempt < 200; attempt += 1) {
    const candidate = slugCandidate(base, attempt);
    if (!(await projectSlugExists(candidate))) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, projectInputSchema);
  if (!body.ok) return body.response;
  const input = body.data;

  const publish = resolvePublishIntent(input.intent, null, input.publishAt);
  if (!publish.ok) return fail(publish.message, 400);

  const id = await createProject({
    slug: await uniqueSlug(input.title),
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim() || null,
    progress_status: input.progressStatus,
    publish_state: publish.decision.publish_state,
    publish_at: publish.decision.publish_at,
  });

  return ok({ id });
};
