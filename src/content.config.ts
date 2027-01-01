import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { language } from './lib/media';
import { CATEGORIES, ORIGINS, REGIONS } from './lib/site';
import { isYearOrDay } from './lib/numbers';
import { onInstagram, sourceAddress } from './lib/post-link';

// DEMO=1 swaps in invented sample content so the full design can be reviewed.
// It is never used by the deploy workflow.
const demo = process.env.DEMO === '1';
const data = (name: string) => file(demo ? `demo/${name}.json` : `data/${name}.json`);

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((x) => x.id) as [T[number]['id'], ...T[number]['id'][]];
const region = z.enum(ids(REGIONS));
const httpUrl = z.url({ protocol: /^https?$/ });
const day = z.coerce.date();

/** Where a fact came from and when a person last checked it. */
const source = z.object({ name: z.string().min(1), url: httpUrl, checkedOn: day });

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: demo ? './demo/articles' : './content/articles' }),
  schema: z
    .object({
      title: z.string().min(5).max(140),
      summary: z.string().min(20).max(320),
      date: day,
      updated: day.optional(),
      category: z.enum(ids(CATEGORIES)),
      origin: z.enum(Object.keys(ORIGINS) as [keyof typeof ORIGINS, ...(keyof typeof ORIGINS)[]]),
      region: z.enum(['global', ...ids(REGIONS)]),
      country: z.string().optional(),
      organization: z.string().min(1),
      federation: reference('federations').optional(),
      sourceName: z.string().min(1),
      sourceUrl: httpUrl.optional(),
      author: z.string().default('IF3 News'),
      image: z.object({ src: z.string().startsWith('/images/'), alt: z.string().min(5), credit: z.string().min(2), permission: z.string().min(5) }).optional(),
      youtube: z.string().regex(/^[\w-]{11}$/).optional(),
      /** For a story about a podcast episode or a video. sourceName is the show, and sourceUrl is where to play it. */
      media: z.object({ kind: z.enum(['podcast', 'video']), language, seconds: z.number().int().positive().max(24 * 3600) }).strict().optional(),
      correction: z.string().optional(),
      lead: z.boolean().default(false),
      /** false keeps the story off Instagram. true posts it there however old it is. */
      instagram: z.boolean().optional(),
      /** false tags no athlete on Instagram, for a sensitive story that the word list in lib/tags.ts misses. */
      tagAthletes: z.literal(false).optional(),
      draft: z.boolean().default(false),
    })
    .refine((a) => a.sourceUrl || a.origin === 'independent' || a.origin === 'notice', {
      message: 'sourceUrl is required unless the article is our own reporting (independent) or an editors’ notice',
    })
    .refine((a) => !a.media || a.sourceUrl, { message: 'a story with media needs a sourceUrl where it can be played' })
    .refine((a) => !a.sourceUrl || sourceAddress(a.sourceUrl) === a.sourceUrl, { message: 'an Instagram sourceUrl must be one post, written https://www.instagram.com/p/CODE/ or https://www.instagram.com/reel/CODE/ with nothing after it' })
    .refine((a) => !a.sourceUrl || !onInstagram(a.sourceUrl) || / on Instagram$/.test(a.sourceName), { message: 'a story from an Instagram post needs a sourceName that ends with "on Instagram"' }),
});

/** One published number, as its source gives it. Never an estimate: leave the number out instead. */
const figure = z
  .object({
    count: z.number().int().positive(),
    precision: z.enum(['exact', 'about', 'more-than']).default('exact'),
    /** Year or day the number refers to. Leave out when the source gives none. */
    asOf: z.string().refine(isYearOrDay, 'needs a year (2025) or a real date (2025-12-31)').optional(),
    /** true when we counted the federation's own club list ourselves. */
    counted: z.boolean().default(false),
    /** Set when the number covers more than functional fitness, e.g. "all gymnastics and fitness". It is shown but not added up. */
    covers: z.string().min(5).max(80).optional(),
    /** The source's own words or table heading, kept short. */
    says: z.string().min(2).max(120),
    note: z.string().max(320).optional(),
    source,
  })
  .strict();

const federations = defineCollection({
  loader: data('federations'),
  schema: z
    .object({
      name: z.string(),
      shortName: z.string().optional(),
      country: z.string(),
      region,
      membership: z.enum(['verified', 'unverified', 'former']),
      membershipSource: source.optional(),
      website: httpUrl.optional(),
      newsPage: httpUrl.optional(),
      rss: httpUrl.optional(),
      social: z.array(z.object({ label: z.string(), url: httpUrl })).default([]),
      contact: z.string().optional(),
      about: z.string().optional(),
      /** Clubs, people counted through the clubs, and people who are members of the federation themselves. */
      numbers: z.object({ clubs: figure.optional(), members: figure.optional(), individuals: figure.optional() }).strict().optional(),
    })
    .refine((f) => f.membership === 'unverified' || f.membershipSource, {
      message: 'membership can only be "verified" or "former" with a membershipSource (name, url, checkedOn)',
    }),
});

const events = defineCollection({
  loader: data('events'),
  schema: z
    .object({
      name: z.string(),
      status: z.enum(['confirmed', 'provisional', 'awaiting', 'cancelled']),
      level: z.enum(['world', 'european', 'national', 'qualifier', 'sanctioned']),
      groups: z.array(z.enum(['Senior', 'Team', 'Junior', 'Masters', 'Adaptive'])).default([]),
      year: z.number().int(),
      start: day.optional(),
      end: day.optional(),
      /** What an official source says when exact dates are not set, e.g. "November or December 2027". */
      expected: z.string().max(80).optional(),
      country: z.string().optional(),
      region: region.optional(),
      city: z.string().optional(),
      venue: z.string().optional(),
      organizer: z.string().optional(),
      federation: reference('federations').optional(),
      website: httpUrl.optional(),
      registration: httpUrl.optional(),
      /** The event on Circle21, Competition Corner and the like. Link only: dates come from the federation or organizer. */
      listings: z.array(z.object({ label: z.string().max(40), url: httpUrl })).default([]),
      stream: z.object({ label: z.string(), url: httpUrl, free: z.boolean() }).optional(),
      results: httpUrl.optional(),
      source: source.optional(),
    })
    .refine((e) => e.status === 'awaiting' || (e.source && e.start), {
      message: 'events need a start date and a source, unless their status is "awaiting"',
    })
    .refine((e) => e.status !== 'awaiting' || !(e.start || e.end), {
      message: 'an "awaiting" event must not carry a date; use "expected" for a rough period, or "provisional" with a source',
    })
    .refine((e) => e.source || !(e.expected || e.country || e.city || e.venue), {
      message: 'a place or an expected period needs a source',
    })
    .refine((e) => !e.end || (e.start && e.end >= e.start), { message: 'end is before start' }),
});

const results = defineCollection({
  loader: data('results'),
  schema: z.object({
    competition: z.string(),
    level: z.enum(['world', 'european', 'national', 'sanctioned']),
    year: z.number().int(),
    country: z.string(),
    federation: reference('federations').optional(),
    division: z.string(),
    ageCategory: z.string(),
    gender: z.enum(['Women', 'Men', 'Mixed', 'Open']).optional(),
    podium: z
      .array(z.object({ place: z.number().int().min(1).max(3), name: z.string(), country: z.string() }))
      .min(1),
    source,
  }),
});

export const collections = { articles, federations, events, results };
