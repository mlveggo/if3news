// What a story looks like on Instagram. The build (pictures), scripts/instagram.mjs and the tests
// share this file, so it must not depend on Astro.

/** Older stories are posted only if an editor has chosen them with "instagram: true". The others get no picture, which keeps the build fast. */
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

/** Why a story is not posted and gets no picture, if that is so. */
export function whyNot(s: Story) {
  if (s.instagram === false) return 'the story says "instagram: false"';
  if (!s.instagram && !isRecent(s.date)) return `the news is more than ${PICTURE_DAYS} days old`;
}
