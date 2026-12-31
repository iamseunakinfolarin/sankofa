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
  return error.issues
    .map((issue) => {
      const message = /received undefined$/.test(issue.message) ? 'this is missing' : issue.message;
      return `${file}: ${issue.path.join('.') || '(file)'}: ${message}`;
    })
    .join('\n');
}

const imageFile = fileName.regex(/\.(jpe?g|png|webp)$/i, 'images must be .jpg, .png or .webp');

/**
 * The app's fonts have been checked for Latin-script languages (Yoruba, Igbo, Hausa, Swahili and the like).
 * Text in another script would be drawn in a fallback font or as empty boxes, so it is refused until a font is added.
 */
export function fontsCanDraw(text: string): boolean {
  return /^[\u0000-\u024F\u0250-\u02AF\u02B0-\u02FF\u0300-\u036F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20BF]*$/u.test(text);
}
const drawable = (label: string) =>
  z.string().trim().min(1).refine(fontsCanDraw, `${label} uses letters the app's fonts have not been checked for (Latin-script languages only for now)`);

const legalFields = {
  needs_legal_review: z.boolean().default(false),
  legal_reviewed_at: isoDate.optional(),
};

export const languagesSchema = z.array(
  z.object({ code: z.string().regex(/^[a-z]{2,3}$/, 'use a language code such as "yo" or "sw"'), name: z.string().min(1) }),
);

export const peopleSchema = z.array(
  z
    .object({
      slug,
      name: z.string().min(1),
      born: z.string().optional(),
      died: z.string().optional(),
      // Living people: the documented public record only, and a legal read for any story or profile about them.
      is_living: z.boolean(),
      country: z.string().optional(),
      summary: z.string().max(200).optional(),
      // A "Great African": gets a profile page in the library. People only named in a story leave this out.
      featured: z.boolean().default(false),
      profile: z.string().max(3000).optional(),
      // A file in the people/ folder.
      portrait: z
        .object({
          file: imageFile,
          credit: z.string().trim().min(1, 'say where the portrait came from and its licence, or that it is an illustration'),
        })
        .optional(),
      sources: z.array(sourceSchema).default([]),
      review: reviewSchema,
      ...legalFields,
    })
    .superRefine((person, ctx) => {
      if (!person.featured) return;
      if (!person.profile?.trim()) ctx.addIssue({ code: 'custom', path: ['profile'], message: 'a featured person needs a profile' });
      if (person.sources.length < 1) ctx.addIssue({ code: 'custom', path: ['sources'], message: 'a featured person needs at least one source' });
      if (person.is_living && !person.needs_legal_review) {
        ctx.addIssue({ code: 'custom', path: ['needs_legal_review'], message: 'a profile of a living person needs a legal read: set "needs_legal_review": true' });
      }
    }),
);

export const proverbSchema = z.object({
  slug,
  language: z.string(),
  original_text: drawable('the proverb'),
  translation: z.string().trim().min(1),
  meaning: z.string().optional(),
  // The short story behind the proverb.
  story: z.string().optional(),
  // The people the proverb comes from. Always credited.
  people_group: z.string().trim().min(1, 'credit the people this proverb comes from'),
  // Optional: a native-speaker reading, added later. Never a synthesized voice.
  audio: fileName.regex(/\.m4a$/i, 'audio must be an .m4a file').optional(),
  sources: z.array(sourceSchema).default([]),
  review: reviewSchema,
});
export type ProverbManifest = z.infer<typeof proverbSchema>;

export const phraseSchema = z.object({
  slug,
  language: z.string(),
  original_text: drawable('the phrase'),
  literal_translation: z.string().trim().min(1),
  usage_note: z.string().optional(),
  // Recorded by a native speaker. Never a synthesized voice.
  audio: fileName.regex(/\.m4a$/i, 'audio must be an .m4a file'),
  speaker_credit: z.string().trim().min(1, 'credit the native speaker who recorded this'),
  review: reviewSchema,
});
export type PhraseManifest = z.infer<typeof phraseSchema>;

export const factsSchema = z.array(
  z.object({
    slug,
    pillar: slug,
    text: z.string().trim().min(1).max(280),
    // The story that tells more.
    story: slug.optional(),
    sources: z.array(sourceSchema).min(1, 'every fact needs at least one source'),
    review: reviewSchema,
  }),
);

/** One month of daily picks: schedule/<year>-<month>.json. Any slot can be left out; the app then picks by rotation. */
export const scheduleSchema = z.array(
  z
    .object({
      date: isoDate,
      // The story of the day is a story or a Short, not both.
      story: slug.optional(),
      short: slug.optional(),
      proverb: slug.optional(),
      phrase: slug.optional(),
      person: slug.optional(),
      fact: slug.optional(),
    })
    .refine((day) => !(day.story && day.short), { message: 'name a story or a Short for the day, not both', path: ['short'] }),
);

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
      proverbs: z.array(slug).default([]),
    })
    .default({ countries: [], eras: [], people: [], proverbs: [] }),
  images: z.array(storyImageSchema).default([]),
  sources: z.array(sourceSchema).min(2, 'every story needs at least two sources'),
  review: reviewSchema,
  ...legalFields,
});
export type StoryHeader = z.infer<typeof storyHeaderSchema>;
