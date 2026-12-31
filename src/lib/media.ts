import { z } from 'astro/zod';

/** Spoken languages on the Watch page. Add one here before using it in data/media.json. */
export const LANGUAGES = {
  en: 'English', sv: 'Swedish', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese',
  da: 'Danish', hu: 'Hungarian', lt: 'Lithuanian', no: 'Norwegian',
  zxx: 'No talking', // the standard codes for "no spoken language" and "not known"
  und: 'Language not checked',
} as const;

/** Who made it, so nobody mistakes a fan podcast for an official message. */
export const MAKERS = {
  if3: 'From IF3',
  federation: 'From a national federation',
  partner: 'From the organizer or broadcaster',
  independent: 'Independent maker',
} as const;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const line = (max: number) => z.string().trim().min(3).max(max).regex(/^[^\n<>]*$/, 'plain text on one line only');
export const day = z.iso.date();
export const language = z.enum(keys(LANGUAGES));
const link = z.string().regex(/^https:\/\/(open\.spotify\.com\/show\/\w{22}|www\.youtube\.com\/(@[\w.-]+|channel\/UC[\w-]{22}|playlist\?list=PL[\w-]+)|podcasts\.apple\.com\/[a-z]{2}\/podcast\/[\w%-]+\/id\d+)$/, 'must be a Spotify or Apple Podcasts show, or a YouTube channel or playlist');

const item = z
  .strictObject({
    title: line(160),
    /** The channel or show, spelled as on the platform. */
    by: line(80),
    language,
    maker: z.enum(keys(MAKERS)),
    region: z.enum(['global', 'europe', 'africa', 'asia', 'north-america', 'south-america', 'oceania']),
    country: line(60).optional(),
    /** The day it was first published. */
    date: day,
    seconds: z.int().positive().max(24 * 3600),
    youtube: z.string().regex(/^[\w-]{11}$/).optional(),
    spotify: z.string().regex(/^\w{22}$/).optional(),
    apple: z.string().regex(/^https:\/\/podcasts\.apple\.com\/[a-z]{2}\/podcast\/[\w%-]+\/id\d+\?i=\d+$/, 'must be an Apple Podcasts episode').optional(),
    /** One line in our own words on why it is worth the time. */
    why: line(200),
    checkedOn: day,
  })
  .refine((m) => m.youtube || m.spotify || m.apple, { message: 'needs a link to YouTube, Spotify or Apple Podcasts' })
  .refine((m) => m.date <= m.checkedOn, { message: 'was published after we checked it' });

const show = z
  .strictObject({
    name: line(80),
    url: link,
    language,
    about: line(240),
    /** Episodes about IF3 or federation sport that we found, out of all episodes in the feed. */
    relevant: z.int().positive(),
    total: z.int().positive(),
    countedOn: day,
    /** Shown on the Instagram card of a story about the show. Only with a yes from the people who make it. */
    cover: z.strictObject({ src: z.string().startsWith('/images/covers/'), permission: line(160), /** The yes also covers the pictures of single episodes. */ episodes: z.boolean().optional() }).optional(),
  })
  .refine((s) => s.relevant <= s.total, { message: 'has more relevant episodes than episodes' });

/** A role is listed only with the official page that proves it. */
const person = z.strictObject({ name: line(80), role: line(120), proof: z.url({ protocol: /^https$/ }), checkedOn: day });

const channel = z.strictObject({
  name: line(120),
  url: link,
  maker: z.enum(['if3', 'federation']),
  about: line(240),
  /** How we know who runs the channel. */
  basis: line(160),
  checkedOn: day,
});

const media = z.strictObject({ items: z.array(item), people: z.array(person), shows: z.array(show), channels: z.array(channel) });

export type Media = z.infer<typeof media>;
export type MediaItem = Media['items'][number];

/** Checks the Watch page data and returns it newest first. Throws on the first sign of trouble, which stops the build. */
export function parseMedia(raw: unknown, now = new Date()): Media {
  const result = media.safeParse(raw);
  const names = (raw ?? {}) as Record<string, { title?: string; name?: string }[] | undefined>;
  const problems = result.success
    ? []
    : result.error.issues.map(({ path: [list, i, ...rest], message }) => {
        const entry = names[String(list)]?.[Number(i)];
        return `${String(list)} "${entry?.title ?? entry?.name ?? String(i)}"${rest.length ? `, ${rest.join('.')}` : ''}: ${message}`;
      });
  if (result.success) {
    const { items, people, shows, channels } = result.data;
    const seen = new Set<string>();
    for (const id of [...items.flatMap((m) => [m.youtube, m.spotify, m.apple]), ...people.map((p) => p.name), ...[...shows, ...channels].map((s) => s.url)]) {
      if (id && seen.has(id)) problems.push(`${id} is listed twice`);
      if (id) seen.add(id);
    }
    for (const p of people) if (!items.some((m) => `${m.title} ${m.why}`.includes(p.name))) problems.push(`people "${p.name}" is not in any item`);
    // One day of slack: it can already be tomorrow where the editor sits.
    const latest = new Date(+now + 864e5).toISOString().slice(0, 10);
    for (const d of [...items.map((m) => m.checkedOn), ...shows.map((s) => s.countedOn), ...[...people, ...channels].map((c) => c.checkedOn)]) if (d > latest) problems.push(`${d} is in the future`);
  }
  if (!result.success || problems.length) throw new Error(`data/media.json is not valid:\n- ${problems.join('\n- ')}`);
  return { ...result.data, items: result.data.items.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)) };
}

/** What an item can be played as. An episode that is also on YouTube counts as both. */
export const kinds = (m: Pick<MediaItem, 'youtube' | 'spotify' | 'apple'>) => [m.youtube && 'video', (m.spotify || m.apple) && 'podcast'].filter((k): k is 'video' | 'podcast' => !!k);

/** 61 → "1 min", 4980 → "1 h 23 min" */
export function length(seconds: number) {
  const min = Math.max(1, Math.round(seconds / 60)), h = Math.floor(min / 60);
  return [h && `${h} h`, min % 60 && `${min % 60} min`].filter(Boolean).join(' ');
}

/** "Podcast in Swedish, 1 h 42 min" */
export const describe = (m: { kind: 'podcast' | 'video'; language: keyof typeof LANGUAGES; seconds: number }) =>
  `${m.kind === 'video' ? 'Video' : 'Podcast'}${m.language === 'zxx' || m.language === 'und' ? '' : ` in ${LANGUAGES[m.language]}`}, ${length(m.seconds)}`;

/**
 * Filter rules in plain CSS, so the buttons work without JavaScript: a row
 * hides when a picked type or language is not its own, and the "nothing here"
 * line shows for the combinations that are empty.
 */
export function filterCss(items: MediaItem[]) {
  const picked = (group: string, value: string) => `:has(#${group}-${value}:checked)`;
  const languages = [...new Set(items.map((m) => m.language))], types = ['video', 'podcast'] as const;
  const empty = types.flatMap((t) => ['all', ...languages].filter((l) => !items.some((m) => (l === 'all' || m.language === l) && kinds(m).includes(t))).map((l) => `.watch${picked('type', t)}${picked('lang', l)} .none`));
  return [
    ...types.map((t) => `.watch${picked('type', t)} .clip:not([data-kinds~="${t}"]){display:none}`),
    ...languages.map((l) => `.watch${picked('lang', l)} .clip:not([data-lang="${l}"]){display:none}`),
    '.watch .none{display:none}',
    ...(empty.length ? [`${empty.join(',')}{display:block}`] : []),
  ].join('\n');
}
