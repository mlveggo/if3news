import { extractLinks, parseFeed, plain } from './feeds.mjs';
import { hash } from './submissions.mjs';

const BLOCK = /<\/?(?:p|div|li|ul|ol|h\d|tr|td|th|table|br|section|article|header|footer|nav|figure|figcaption|details|summary)\b[^>]*>/gi;

/** The text of a page as a reader sees it, one line per paragraph, heading or cell. */
export const pageLines = (html) =>
  html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|head|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/\s+/g, ' ').replace(BLOCK, '\n').split('\n').map(plain).filter(Boolean);

/**
 * The season each line belongs to: the year in the short heading above it.
 * Bare years in a row are a menu, not headings, so they say nothing about the lines below.
 */
function seasons(lines) {
  const bare = (l) => /^20\d\d$/.test(l ?? '');
  let now = '';
  return lines.map((l, i) => {
    const year = l.length <= 40 && l.match(/\b20\d\d\b/)?.[0];
    if (year) now = bare(l) && (bare(lines[i - 1]) || bare(lines[i + 1])) ? '' : year;
    return now;
  });
}

/**
 * The parts of a page that announce results: `lines` of text, `links`, or articles in a `feed` whose title and text match.
 * Each gets an id. For a line it includes the season, because a champion can win again next year.
 * A line that is there twice in a season counts twice.
 */
export function findings(page, { text, url }) {
  const re = new RegExp(page.feed ?? page.links ?? page.lines, 'iu');
  let found;
  if (page.feed) found = parseFeed(text, url, true).filter((i) => re.test(`${i.title}\n${i.text}`)).map((i) => ({ key: i.url, date: i.date }));
  else if (page.links) found = extractLinks(text, url, page.links, 0).map((i) => ({ key: i.url }));
  else {
    const lines = pageLines(text), season = seasons(lines);
    found = lines.map((s, i) => ({ s, key: `${/\b20\d\d\b/.test(s) ? '' : season[i]} ${s.toLowerCase()}`.trim() })).filter(({ s }) => re.test(s)).map(({ key }) => ({ key }));
  }
  const times = new Map();
  return found.map(({ key, date }) => {
    times.set(key, (times.get(key) ?? 0) + 1);
    return { ...(date && { date }), id: hash(`${page.id} ${key} ${times.get(key)}`).slice(0, 10) };
  });
}

const SEEN = /<!-- seen: ([0-9a-f ]+) -->/;
export const readSeen = (body) => body?.match(SEEN)?.[1].split(' ') ?? [];

/**
 * One issue for everything new on one page. It holds only counts, days and our own address for the page:
 * headlines and links can contain names, and the issues are public for good.
 */
export function resultsIssue(page, fresh) {
  const n = fresh.length, what = `${n} new ${page.lines ? 'line' : page.links ? 'link' : 'article'}${n === 1 ? '' : 's'}`;
  const days = [...new Set(fresh.map((f) => f.date).filter(Boolean))].sort();
  return {
    title: `[Results] ${page.name}: ${what}`,
    body: `<!-- seen: ${fresh.map((f) => f.id).join(' ')} -->
There ${n === 1 ? 'is' : 'are'} ${what} about results on an official page: ${page.look ?? page.url}
${days.length ? `\nPublished ${days.join(', ')}.\n` : ''}
1. Compare the page with \`data/results.json\`. It can also be a small correction.
2. Add what is missing, with the page as \`source\`. Results we may not copy go in \`data/leaderboards.json\` as a link. In junior classes, add only the name, the country and the place.
3. Close this issue. The same results are not reported again.

This is not a story, so the \`approved\` label does nothing useful here.`,
    labels: ['data', 'needs-review'],
  };
}
