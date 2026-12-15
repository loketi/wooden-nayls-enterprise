import type { APIRoute } from 'astro';

import { createProduct, getCategoryById, productSlugExists } from '../../../../lib/db';
import { fail, ok, readJson } from '../../../../lib/admin-api';
import { productInputSchema } from '../../../../lib/admin-schema';
import { resolvePublishIntent } from '../../../../lib/admin';
import { slugify, slugCandidate } from '../../../../lib/slug';

export const prerender = false;

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name, 'product');
  for (let attempt = 1; attempt < 200; attempt += 1) {
    const candidate = slugCandidate(base, attempt);
    if (!(await productSlugExists(candidate))) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, productInputSchema);
  if (!body.ok) return body.response;
  const input = body.data;

  if (input.categoryId !== null) {
    const cat = await getCategoryById(input.categoryId);
    if (!cat) return fail('Please choose a category from the list.', 400);
  }

  const publish = resolvePublishIntent(input.intent, null, input.publishAt);
  if (!publish.ok) return fail(publish.message, 400);

  const id = await createProduct({
    slug: await uniqueSlug(input.name),
    name: input.name.trim(),
    description: input.description.trim(),
    category_id: input.categoryId,
    price_kes: input.priceKes,
    old_price_kes: input.oldPriceKes,
    publish_state: publish.decision.publish_state,
    publish_at: publish.decision.publish_at,
  });

  return ok({ id });
};
