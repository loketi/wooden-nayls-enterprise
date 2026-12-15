/** Small helpers for admin JSON API routes. */

import { adminMutationProblem } from './admin';
import { firstIssue } from './admin-schema';
import type { z } from 'zod';

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export function ok<T extends Record<string, unknown>>(data: T = {} as T): Response {
  return json({ ok: true, ...data });
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ ok: false, message, ...extra }, status);
}

export async function readJson<T>(request: Request, schema: z.ZodType<T>): Promise<
  | { ok: true; data: T }
  | { ok: false; response: Response }
> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: fail('The page sent information the server could not read. Please reload and try again.', 400) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, response: fail(firstIssue(parsed.error), 400) };
  return { ok: true, data: parsed.data };
}

export function ensureMutation(request: Request): Response | null {
  const problem = adminMutationProblem(request);
  if (!problem) return null;
  return fail(problem, 403);
}

export function parseId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}
