import { z } from 'zod';

// Slugs are permanent and become share links: lowercase words joined by hyphens.
export const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use lowercase letters, numbers and hyphens, for example "mansa-musa"')
  .max(80);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use a date like 2026-12-28');

export const sourceSchema = z.object({
  title: z.string().min(1),
  author: z.string().min(1).optional(),
  publisher: z.string().min(1).optional(),
  year: z.number().int().min(0).max(2100).optional(),
  url: z.url().optional(),
});
export type SourceInput = z.infer<typeof sourceSchema>;

// Nothing is published without a named reviewer and review date.
export const reviewSchema = z.object({
  reviewed_by: z.string().trim().min(1, 'name the person who reviewed this'),
  reviewed_at: isoDate,
});

export const pillarsSchema = z
  .array(
    z.object({
      slug,
      name: z.string().min(1),
      description: z.string().optional(),
      sort_order: z.number().int().default(0),
    }),
  )
  .min(1);

export const countriesSchema = z.array(
  z.object({ code: z.string().regex(/^[A-Z]{2}$/, 'use a two-letter country code such as "NG"'), name: z.string().min(1) }),
);

export const erasSchema = z.array(
  z.object({
    slug,
    name: z.string().min(1),
    start_year: z.number().int().optional(),
    end_year: z.number().int().optional(),
  }),
);

const fileName = z.string().regex(/^[^/\\]+$/, 'give a file name inside this folder, not a path');

export const shortSchema = z.object({
  slug,
  title: z.string().min(1).max(120),
  description: z.string().max(600).optional(),
  pillar: slug,
  // The story this Short is based on. Optional so sample Shorts can arrive before their stories.
  story: slug.optional(),
  is_dramatized: z.boolean(),
  sort_order: z.number().int().default(0),
  video: fileName,
  poster: fileName,
  captions: fileName,
  tags: z
    .object({
      countries: z.array(z.string()).default([]),
      eras: z.array(slug).default([]),
    })
    .default({ countries: [], eras: [] }),
  sources: z.array(sourceSchema).min(1, 'every Short needs at least one source'),
  review: reviewSchema,
});
export type ShortManifest = z.infer<typeof shortSchema>;

/** Turns a Zod error into lines a content editor can act on. */
export function explain(file: string, error: z.ZodError): string {
  return error.issues.map((issue) => `${file}: ${issue.path.join('.') || '(file)'}: ${issue.message}`).join('\n');
}

export const peopleSchema = z.array(
  z.object({
    slug,
    name: z.string().min(1),
    born: z.string().optional(),
    died: z.string().optional(),
    // Living people: the documented public record only, and a legal read for any story about them.
    is_living: z.boolean(),
    country: z.string().optional(),
    summary: z.string().optional(),
    review: reviewSchema,
  }),
);

const imageFile = fileName.regex(/\.(jpe?g|png|webp)$/i, 'images must be .jpg, .png or .webp');

export const collectionSchema = z.object({
  slug,
  title: z.string().min(1).max(120),
  description: z.string().max(600).optional(),
  pillar: slug,
  sort_order: z.number().int().default(0),
  cover: z
    .object({
      file: imageFile,
      // Where the image came from and its licence, or a plain statement that it is an illustration.
      credit: z.string().trim().min(1, 'say where the cover came from, or that it is an illustration'),
    })
    .optional(),
  // The reading order. Each entry is a story file in this folder, without ".md".
  stories: z.array(slug).min(1, 'list the stories in reading order'),
  review: reviewSchema,
});
export type CollectionManifest = z.infer<typeof collectionSchema>;

const storyImageSchema = z
  .object({
    file: imageFile,
    // Read aloud by screen readers.
    alt: z.string().trim().min(1, 'describe the image for readers who cannot see it'),
    caption: z.string().optional(),
    kind: z.enum(['photo', 'illustration']),
    credit: z.string().trim().min(1).optional(),
  })
  .refine((image) => image.kind !== 'photo' || Boolean(image.credit), {
    message: 'a photo needs a credit with its source and licence',
    path: ['credit'],
  });

/** The header at the top of a story file. */
export const storyHeaderSchema = z.object({
  title: z.string().min(1).max(160),
  summary: z.string().max(300).optional(),
  // Defaults to the collection's pillar.
  pillar: slug.optional(),
  // Defaults to true for the first story of a collection and false for the rest.
  is_free: z.boolean().optional(),
  tags: z
    .object({
      countries: z.array(z.string()).default([]),
      eras: z.array(slug).default([]),
      people: z.array(slug).default([]),
    })
    .default({ countries: [], eras: [], people: [] }),
  images: z.array(storyImageSchema).default([]),
  sources: z.array(sourceSchema).min(2, 'every story needs at least two sources'),
  review: reviewSchema,
  needs_legal_review: z.boolean().default(false),
  legal_reviewed_at: isoDate.optional(),
});
export type StoryHeader = z.infer<typeof storyHeaderSchema>;
