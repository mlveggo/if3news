import { extractLinks, parseFeed, plain } from './feeds.mjs';
import { hash, inert } from './submissions.mjs';

const BLOCK = /<\/?(?:p|div|li|ul|ol|h\d|tr|td|th|table|br|section|article|header|footer|nav|figure|figcaption|details|summary)\b[^>]*>/gi;

/** The text of a page as a reader sees it, one line per paragraph, heading or cell. */
export const pageLines = (html) =>
  html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|head|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/\s+/g, ' ').replace(BLOCK, '\n').split('\n').map(plain).filter(Boolean);

/**
 * The parts of a page that announce results: `lines` of text, `links` or `feed` titles that match.
 * Each gets an id. A line that is there twice counts twice, because a champion can win again next year.
 */
export function findings(page, { text, url }) {
  const like = (pattern) => { const re = new RegExp(pattern, 'iu'); return (s) => re.test(s); };
  const found = page.feed ? parseFeed(text, url).filter((i) => like(page.feed)(i.title)).map((i) => ({ key: i.url, title: i.title, url: i.url }))
    : page.links ? extractLinks(text, url, page.links, 0).map((i) => ({ key: i.url, title: i.title, url: i.url }))
    : pageLines(text).filter(like(page.lines)).map((s) => ({ key: s.toLowerCase() }));
  const times = new Map();
  return found.map(({ key, ...rest }) => {
    times.set(key, (times.get(key) ?? 0) + 1);
    return { ...rest, id: hash(`${page.id} ${key} ${times.get(key)}`).slice(0, 10) };
  });
}

const SEEN = /<!-- seen: ([0-9a-f ]+) -->/;
export const readSeen = (body) => body?.match(SEEN)?.[1].split(' ') ?? [];

/** One issue for everything new on one page. It never repeats names, because some pages list athletes under 18. */
export function resultsIssue(page, fresh) {
  const links = fresh.filter((f) => f.url), n = fresh.length;
  const what = links.length ? `${n} new ${n === 1 ? 'link' : 'links'}` : `${n} new ${n === 1 ? 'line' : 'lines'}`;
  const list = links.slice(0, 10).map((f) => `- ${inert(f.title) && `${inert(f.title)}: `}${f.url}`);
  if (links.length > list.length) list.push(`- and ${links.length - list.length} more`);
  return {
    title: `[Results] ${page.name}: ${what}`,
    body: `<!-- seen: ${fresh.map((f) => f.id).join(' ')} -->
There ${n === 1 ? 'is' : 'are'} ${what} about results on an official page: ${page.url}
${list.length ? `\n${list.join('\n')}\n` : ''}
1. Compare the page with \`data/results.json\`. It can also be a small correction.
2. Add what is missing, with the page as \`source\`. Results we may not copy go in \`data/leaderboards.json\` as a link. Leave out age groups under 18.
3. Close this issue. The same ${links.length ? 'links' : 'lines'} are not reported again.

This is not a story, so the \`approved\` label does nothing useful here.`,
    labels: ['data', 'needs-review'],
  };
}
