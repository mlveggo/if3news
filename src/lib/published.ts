// When a story came out on this site. That can be weeks after the source published the news.
// The tests share this file, so it must also run outside Astro.

/** The first stories came in by the dozen when the site was new, on or before 28 December 2026. They keep the date of their source. */
export const SINCE = '2026-12-29';

export type Published = { /** The day a reader could first see it here. */ day: Date; /** The exact time, to order stories from one day. */ time: number };

/** `merged` is when the story came to the main branch, in milliseconds. Without it, the date of the source is all there is. */
export function published(source: Date, merged?: number): Published {
  const day = merged === undefined ? undefined : new Date(new Date(merged).toISOString().slice(0, 10));
  // A day that has begun where the source is can still be yesterday in UTC, so a story never comes out before its source.
  return day && +day >= +new Date(SINCE) ? { day: day > source ? day : source, time: merged! } : { day: source, time: 0 };
}

type Dated = { id: string; data: { date: Date }; published: Published };
/** Latest on the site first. Stories that came at the same time go by the date of the source. */
export const latestFirst = (a: Dated, b: Dated) =>
  +b.published.day - +a.published.day || b.published.time - a.published.time || +b.data.date - +a.data.date || a.id.localeCompare(b.id);
