// What a story looks like on Instagram. The build (pictures), scripts/instagram.mjs and the tests
// share this file, so it must also run outside Astro.
import { describe } from './media.ts';

/** Older stories are posted only if an editor has chosen them with "instagram: true". The others get no picture, which keeps the build fast. */
export const PICTURE_DAYS = 60;

export type Story = { title: string; summary: string; date: Date | string; country?: string; sourceName: string; instagram?: boolean; media?: Parameters<typeof describe>[0] };

export const isRecent = (date: Date | string, now = Date.now()) => now - +new Date(date) < PICTURE_DAYS * 864e5;

const longDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
export const label = (s: Pick<Story, 'country' | 'date'>) => `${s.country ?? 'International'} · ${longDate.format(new Date(s.date))}`;

/** An @name notifies that person. Only the accounts picked in tags.ts are tagged, so the sign is taken out everywhere else. */
const quiet = (s: string) => s.replace(/@(?=\w)/g, '');

/** An address as people write it. */
export const short = (url: string | URL) => String(url).replace(/^https?:\/\//, '').replace(/^[^/]+\/$/, (host) => host.slice(0, -1));

/**
 * Links cannot be tapped in a caption, so it points to the link in the profile, which opens the page /instagram/.
 * The story's address must stay in the text: scripts/instagram.mjs looks for it, so that nothing is posted twice.
 */
export const caption = (s: Story, url: string, accounts: string[] = [], hashtags: string[] = []) =>
  [quiet(`${s.title}\n\n${s.summary}\n\n${s.media ? `${describe(s.media)}\n` : ''}Source: ${s.sourceName}\nFull story: tap the link in our profile, or go to ${short(url)}\n\nIF3 News is independent and not run by IF3.`), accounts.map((a) => `@${a}`).join(' '), hashtags.map((h) => `#${h}`).join(' ')].filter(Boolean).join('\n\n');

/** Everything the picture says, for people who cannot see it. Instagram takes at most 1000 characters. */
export const altText = (s: Story, home: string | URL) =>
  quiet(`Yellow card with text. ${label(s)}. ${s.media ? `${describe(s.media)}, from ${s.sourceName}. ` : ''}${s.title}${/[.?!…]$/.test(s.title) ? '' : '.'} ${s.summary} IF3 News, ${short(home)}. Independent. Not run by IF3.`).slice(0, 1000);

/**
 * The cards for readers from Instagram: every story on the account, in its order, however old the news has become.
 * Then other news that could be posted, in the order it comes in, to fill the page up to `fill` cards. Notes about the site itself are not news.
 */
export function cards<T extends { id: string; data: Story & { origin?: string } }>(stories: T[], order: string[], fill = 60) {
  const posted = order.flatMap((id) => stories.find((s) => s.id === id) ?? []);
  const others = stories.filter((s) => !posted.includes(s) && !whyNot(s.data) && s.data.origin !== 'notice');
  return [...posted, ...others.slice(0, Math.max(0, fill - posted.length))];
}

/** Why a story is not posted and gets no picture, if that is so. */
export function whyNot(s: Story) {
  if (s.instagram === false) return 'the story says "instagram: false"';
  if (!s.instagram && !isRecent(s.date)) return `the news is more than ${PICTURE_DAYS} days old, so the site has no picture for it. Add "instagram: true" to the story to change that`;
}
