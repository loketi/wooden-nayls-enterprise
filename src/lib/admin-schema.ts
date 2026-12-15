/**
 * Input schemas for the admin API (AGENTS.md rule 3).
 *
 * Every JSON body and multipart field is parsed here before it reaches D1 or
 * R2. Messages are written for the owner, not for developers.
 */

import { z } from 'zod';

import { youtubeEmbedUrl } from './media';
import { nairobiInputToUtc } from './time';
import { PROGRESS_STATUSES } from './visibility';

export const projectIdSchema = z.coerce.number().int().positive();

const titleSchema = z
  .string()
  .trim()
  .min(1, 'Please enter a title.')
  .max(120, 'Keep the title under 120 characters.');

const descriptionSchema = z
  .string()
  .trim()
  .min(1, 'Please write a short description.')
  .max(8000, 'Keep the description under 8,000 characters.');

const locationSchema = z
  .string()
  .trim()
  .max(120, 'Keep the location under 120 characters.')
  .optional()
  .default('');

export const mediaAltSchema = z
  .string()
  .trim()
  .min(1, 'Add a short description for this photo or video.')
  .max(200, 'Keep the description under 200 characters.');

const optionalPixelSize = z.coerce
  .number()
  .int()
  .min(1)
  .max(10000)
  .optional()
  .catch(undefined);

export const projectInputSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    location: locationSchema,
    progressStatus: z.enum(PROGRESS_STATUSES, {
      message: 'Choose whether the project is upcoming, in progress or completed.',
    }),
    intent: z.enum(['keep', 'draft', 'publish', 'schedule', 'archive'], {
      message: 'Choose what to do with this project.',
    }),
    publishAt: z.string().trim().optional().default(''),
  })
  .superRefine((value, context) => {
    if (value.intent !== 'schedule') return;

    if (!value.publishAt) {
      context.addIssue({
        code: 'custom',
        path: ['publishAt'],
        message: 'Choose the date and time to publish this project.',
      });
      return;
    }

    if (!nairobiInputToUtc(value.publishAt)) {
      context.addIssue({
        code: 'custom',
        path: ['publishAt'],
        message: 'That date and time is not valid. Please choose it again.',
      });
    }
  });

const productNameSchema = z
  .string()
  .trim()
  .min(1, 'Please enter the product name.')
  .max(120, 'Keep the name under 120 characters.');

const kesSchema = z.coerce
  .number()
  .int('Use whole shillings (no cents).')
  .min(0, 'Price cannot be less than 0.')
  .max(100000000, 'That price looks too large.');

export const productInputSchema = z
  .object({
    name: productNameSchema,
    description: descriptionSchema,
    categoryId: z.union([z.coerce.number().int().positive(), z.literal(''), z.null()]).optional().transform((v) => (v === '' || v === null || v === undefined ? null : Number(v))),
    priceKes: kesSchema,
    oldPriceKes: z.union([z.coerce.number().int(), z.literal(''), z.null()]).optional(),
    intent: z.enum(['keep', 'draft', 'publish', 'schedule', 'archive'], {
      message: 'Choose what to do with this product.',
    }),
    publishAt: z.string().trim().optional().default(''),
  })
  .superRefine((value, context) => {
    if (value.intent === 'schedule') {
      if (!value.publishAt) {
        context.addIssue({ code: 'custom', path: ['publishAt'], message: 'Choose the date and time to publish this product.' });
      } else if (!nairobiInputToUtc(value.publishAt)) {
        context.addIssue({ code: 'custom', path: ['publishAt'], message: 'That date and time is not valid. Please choose it again.' });
      }
    }

    const oldRaw = value.oldPriceKes;
    if (oldRaw === '' || oldRaw === null || oldRaw === undefined) return;
    const old = Number(oldRaw);
    if (!Number.isInteger(old) || old < 0) {
      context.addIssue({ code: 'custom', path: ['oldPriceKes'], message: 'Old price must be a whole number (0 or more).' });
      return;
    }
    if (old <= value.priceKes) {
      context.addIssue({ code: 'custom', path: ['oldPriceKes'], message: 'Old price must be higher than the current price. Leave it empty if there is no discount.' });
    }
  })
  .transform((value) => {
    const oldRaw = value.oldPriceKes;
    const oldPriceKes = oldRaw === '' || oldRaw === null || oldRaw === undefined ? null : Number(oldRaw);
    return {
      name: value.name,
      description: value.description,
      categoryId: value.categoryId ?? null,
      priceKes: value.priceKes,
      oldPriceKes,
      intent: value.intent,
      publishAt: value.publishAt,
    };
  });

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'Please enter a category name.').max(80, 'Keep the category name under 80 characters.'),
});

export const imageMetaSchema = z.object({
  ownerId: z.coerce.number().int().positive(),
  alt: mediaAltSchema,
  width: z.coerce
    .number()
    .int()
    .min(1, 'The photo size could not be read. Please try another photo.')
    .max(1600),
  height: z.coerce
    .number()
    .int()
    .min(1, 'The photo size could not be read. Please try another photo.')
    .max(1600),
});

export const youtubeInputSchema = z
  .object({
    ownerId: z.coerce.number().int().positive(),
    alt: mediaAltSchema,
    url: z.string().trim().min(1, 'Paste the YouTube link.').max(500),
  })
  .superRefine((value, context) => {
    if (!youtubeEmbedUrl(value.url)) {
      context.addIssue({
        code: 'custom',
        path: ['url'],
        message: 'That does not look like a YouTube video link. Copy the link from YouTube and try again.',
      });
    }
  });

export const videoStartSchema = z.object({
  ownerId: z.coerce.number().int().positive(),
  filename: z.string().trim().min(1).max(255),
  contentType: z.literal('video/mp4', {
    message: 'Please choose an MP4 video.',
  }),
  sizeBytes: z.coerce
    .number()
    .int()
    .positive('The video file looks empty. Please choose it again.'),
  alt: mediaAltSchema,
  width: optionalPixelSize,
  height: optionalPixelSize,
});

export const videoPartSchema = z.object({
  key: z.string().regex(/^projects\/\d+\/videos\/[0-9a-f-]+\.mp4$/),
  uploadId: z.string().trim().min(1).max(500),
  partNumber: z.coerce.number().int().min(1).max(10000),
});

export const videoCompleteSchema = z.object({
  ownerId: z.coerce.number().int().positive(),
  key: z.string().regex(/^projects\/\d+\/videos\/[0-9a-f-]+\.mp4$/),
  uploadId: z.string().trim().min(1).max(500),
  parts: z
    .array(
      z.object({
        partNumber: z.coerce.number().int().min(1).max(10000),
        etag: z.string().trim().min(1).max(200),
      }),
    )
    .min(1)
    .max(10000),
  alt: mediaAltSchema,
  byteSize: z.coerce.number().int().positive(),
  width: optionalPixelSize,
  height: optionalPixelSize,
});

export const mediaUpdateSchema = z
  .object({
    action: z.enum(['make-cover']).optional(),
    alt: mediaAltSchema.optional(),
  })
  .refine((value) => value.action !== undefined || value.alt !== undefined, {
    message: 'Choose what to change.',
  });

/** First schema message, suitable for a single friendly error line. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Please check the form and try again.';
}

/** Field-keyed messages for inline form feedback. */
export function fieldIssues(error: z.ZodError): Record<string, string> {
  const messages: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!messages[key]) messages[key] = issue.message;
  }

  return messages;
}
