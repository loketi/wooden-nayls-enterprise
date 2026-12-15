import type { APIRoute } from 'astro';
import { createCategory, listCategories } from '../../../../lib/db';
import { ok, readJson } from '../../../../lib/admin-api';
import { categoryInputSchema } from '../../../../lib/admin-schema';

export const prerender = false;

export const GET: APIRoute = async () => {
  const categories = await listCategories();
  return ok({ categories });
};

export const POST: APIRoute = async ({ request }) => {
  const body = await readJson(request, categoryInputSchema);
  if (!body.ok) return body.response;
  const id = await createCategory(body.data.name);
  return ok({ id });
};
