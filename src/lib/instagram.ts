// What a story looks like on Instagram. The build (pictures), scripts/instagram.mjs and the tests
// share this file, so it must not depend on Astro.

/** Older stories get no picture, which keeps the build fast, and without a picture nothing is posted. */
export const PICTURE_DAYS = 60;
const HASHTAGS = '#functionalfitness #functionalfitnessnews #if3';

export type Story = { title: string; summary: string; date: Date | string; country?: string; sourceName: string; instagram?: boolean };

export const isRecent = (date: Date | string, now = Date.now()) => now - +new Date(date) < PICTURE_DAYS * 864e5;

const longDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
export const label = (s: Pick<Story, 'country' | 'date'>) => `${s.country ?? 'International'} · ${longDate.format(new Date(s.date))}`;

/** An @name in a caption notifies that person, so the sign is taken out. */
const quiet = (s: string) => s.replace(/@(?=\w)/g, '');

export const caption = (s: Story, url: string) =>
  quiet(`${s.title}\n\n${s.summary}\n\nSource: ${s.sourceName}\nFull story: ${url}\n\nIF3 Global News is independent and not run by IF3.\n\n${HASHTAGS}`);

/** Everything the picture says, for people who cannot see it. Instagram takes at most 1000 characters. */
export const altText = (s: Story) =>
  quiet(`Yellow card with text. ${label(s)}. ${s.title}${/[.?!…]$/.test(s.title) ? '' : '.'} ${s.summary} IF3 Global News. Independent. Not run by IF3.`).slice(0, 1000);

const DOPING = /\bdop(?:ing|ed)\b|anti-?doping|steroid|(?:banned|prohibited) substance|\b(?:ADRV|WADA)\b|\b(?:drug|positive|failed|missed|refused|evad\w+)[ -](?:a |the )?(?:drug |sample|test)|provisional(?:ly)? (?:suspen|sanction|ban)/i;

/** Why an editor should post this story by hand, or not at all. */
export function byHand(s: Story, body: string) {
  if (s.instagram === false) return 'the story says "instagram: false"';
  if (DOPING.test(`${s.title}\n${s.summary}\n${body}`)) return 'it mentions doping. Post it by hand if it should be on Instagram';
  if (!isRecent(s.date)) return `the news is more than ${PICTURE_DAYS} days old`;
}
