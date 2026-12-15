import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { deleteDraftProduct, getCategoryById, getProductById, listMedia, updateProduct } from '../../../../lib/db';
import { fail, ok, parseId, readJson } from '../../../../lib/admin-api';
import { productInputSchema } from '../../../../lib/admin-schema';
import { resolvePublishIntent } from '../../../../lib/admin';
import { mediaObjectKeys } from '../../../../lib/admin-media';

export const prerender = false;

export const PUT: APIRoute = async ({ params, request }) => {
  const id = parseId(params.id);
  if (!id) return fail('Product not found.', 404);

  const existing = await getProductById(id);
  if (!existing) return fail('Product not found.', 404);

  const body = await readJson(request, productInputSchema);
  if (!body.ok) return body.response;
  const input = body.data;

  if (input.categoryId !== null) {
    const cat = await getCategoryById(input.categoryId);
    if (!cat) return fail('Please choose a category from the list.', 400);
  }

  const publish = resolvePublishIntent(
    input.intent,
    { publish_state: existing.publish_state, publish_at: existing.publish_at },
    input.publishAt,
  );
  if (!publish.ok) return fail(publish.message, 400);

  const updated = await updateProduct(id, {
    name: input.name.trim(),
    description: input.description.trim(),
    category_id: input.categoryId,
    price_kes: input.priceKes,
    old_price_kes: input.oldPriceKes,
    publish_state: publish.decision.publish_state,
    publish_at: publish.decision.publish_at,
  });

  if (!updated) return fail('Product not found.', 404);
  return ok({ id });
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = parseId(params.id);
  if (!id) return fail('Product not found.', 404);

  const existing = await getProductById(id);
  if (!existing) return fail('Product not found.', 404);
  if (existing.publish_state !== 'draft') {
    return fail('Only draft products can be deleted. You can archive this product instead.', 400);
  }

  const media = await listMedia('product', id);
  const keys = media.flatMap((row) => mediaObjectKeys(row));
  const bucket = env.MEDIA;
  if (keys.length > 0 && bucket) {
    await bucket.delete(keys);
  }

  const deleted = await deleteDraftProduct(id);
  if (!deleted) return fail('This product could not be deleted.', 400);
  return ok({ id });
};
