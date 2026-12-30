/**
 * The address to use as a story's source. Undefined if it is an Instagram link that is not one post: a profile, a
 * Story that is gone after a day, or a "share" link that hides where it leads. A post always gets the same address,
 * without tracking or the account's name. Links to other sites come back as they are.
 */
export function sourceAddress(url: string): string | undefined {
  if (!onInstagram(url)) return url;
  const [, kind, code] = new URL(url).pathname.match(/^\/(?:(?!(?:share|stories)\/)[\w.]{1,30}\/)?(p|reels?)\/([\w-]{5,})\/?$/) ?? [];
  return kind && `https://www.instagram.com/${kind === 'p' ? 'p' : 'reel'}/${code}/`;
}

export const onInstagram = (url: string) => URL.canParse(url) && /(^|\.)(instagram\.com|instagr\.am)\.?$/.test(new URL(url).hostname);
