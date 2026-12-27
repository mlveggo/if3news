import { z } from 'astro/zod';

/** Videos, podcast episodes, shows and channels for /watch/. A bad entry in data/media.json stops the build. */
export const LANGUAGES = {
  da: 'Danish', de: 'German', en: 'English', es: 'Spanish', hu: 'Hungarian', it: 'Italian',
  lt: 'Lithuanian', no: 'Norwegian', pt: 'Portuguese', sv: 'Swedish',
} as const;
/** Who made it, so nobody takes a fan podcast for the federation. */
export const SOURCES = { if3: 'From IF3', federation: 'From a national federation', organizer: 'From an event organiser', independent: 'Independent' } as const;
export const FORMATS = ['interview', 'discussion', 'livestream', 'highlights', 'explainer', 'backstage'] as const;

const YOUTUBE = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/;
const EPISODE = /^https:\/\/(?:open\.spotify\.com\/episode\/\w{22}|podcasts\.apple\.com\/[a-z]{2}\/podcast\/[^/?#\s]+\/id\d+\?i=\d+)$/;
const SHOW = /^https:\/\/(?:open\.spotify\.com\/show\/\w{22}|podcasts\.apple\.com\/[a-z]{2}\/podcast\/[^/?#\s]+\/id\d+)$/;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const day = z.iso.date().refine((d) => d <= new Date().toISOString().slice(0, 10), 'date is in the future');
const text = z.string().trim().min(2);

const item = z.strictObject({
  kind: z.enum(['video', 'podcast']),
  format: z.enum(FORMATS),
  title: text, // as on the platform, without emoji
  by: text, // channel or show
  source: z.enum(keys(SOURCES)),
  language: z.enum(keys(LANGUAGES)),
  speech: z.boolean().default(true), // false: only the title and description are known to be in this language
  date: day,
  seconds: z.int().positive(),
  url: z.string(),
  why: text.max(140), // our own words, never the maker's description
  people: z.array(z.string()),
}).refine((i) => (i.kind === 'video' ? YOUTUBE : EPISODE).test(i.url), { path: ['url'], error: 'needs a plain YouTube link for a video, or a Spotify or Apple Podcasts episode link for a podcast' });

const show = z.strictObject({
  name: text, url: z.string().regex(SHOW), language: z.enum(keys(LANGUAGES)),
  episodes: z.int().positive(), relevant: z.int().positive(), latest: day, why: text.max(140),
}).refine((s) => s.relevant <= s.episodes, { path: ['relevant'], error: 'more relevant episodes than episodes' });

export const mediaSchema = z.strictObject({
  checkedOn: day,
  /** A role is shown only with the official page that proves it. */
  people: z.record(z.string(), z.strictObject({ name: text, role: text, proof: z.url({ protocol: /^https$/ }) })),
  items: z.array(item),
  shows: z.array(show),
  channels: z.array(z.strictObject({ name: text, url: z.string().regex(/^https:\/\/www\.youtube\.com\/@[\w.-]+$/), who: text })),
}).superRefine((m, ctx) => {
  const bad = (message: string) => ctx.addIssue({ code: 'custom', message });
  for (const [what, list] of Object.entries({ items: m.items, shows: m.shows, channels: m.channels })) {
    const urls = list.map((x) => x.url);
    for (const u of new Set(urls.filter((u, i) => urls.indexOf(u) !== i))) bad(`${what}: ${u} is listed twice`);
  }
  const named = new Set(m.items.flatMap((i) => i.people));
  for (const p of named) if (!Object.hasOwn(m.people, p)) bad(`"${p}" is not in people`);
  for (const p of Object.keys(m.people)) if (!named.has(p)) bad(`"${p}" is in people but in no item`);
});

export type Media = z.infer<typeof mediaSchema>;
export type MediaItem = Media['items'][number];

/** Checks the data and puts the newest first. */
export function parseMedia(raw: unknown): Media {
  const r = mediaSchema.safeParse(raw);
  if (!r.success) throw new Error(`media.json: ${z.prettifyError(r.error)}`);
  return { ...r.data, items: r.data.items.toSorted((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)) };
}

export const youtubeId = (url: string) => url.match(YOUTUBE)?.[1];
export const platform = (url: string) => (url.includes('youtube.com') ? 'YouTube' : url.includes('spotify.com') ? 'Spotify' : 'Apple Podcasts');

/** 90 → "1:30 min", 2286 → "38 min", 33753 → "9 h 23 min" */
export function duration(seconds: number) {
  if (seconds < 600) return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min`;
  const min = Math.round(seconds / 60);
  return min < 60 ? `${min} min` : [`${Math.floor(min / 60)} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ');
}
