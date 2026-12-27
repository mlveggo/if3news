// Looks at a website and reports what the collector could use.
//   npm run discover -- https://example.org/
import { findFeeds, parseFeed } from './lib/feeds.mjs';
import { politeGet } from './lib/http.mjs';

const url = process.argv[2] ?? process.env.SOURCE_URL;
if (!url || !URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
  console.error('Give a full web address, for example: npm run discover -- https://example.org/');
  process.exit(1);
}
const gap = Number(process.env.FETCH_GAP ?? 3000);
const page = await politeGet(url, { gap });
console.log(`# ${page.url}\n\nThe page loads and robots.txt allows it.\n\n## Feeds\n`);
const guesses = ['/feed/', '/rss.xml', '/feed.xml', '/atom.xml'].map((p) => new URL(p, page.url).href);
const working = [];
for (const f of new Set([...findFeeds(page.text, page.url), ...guesses])) {
  try {
    const r = await politeGet(f, { gap });
    const items = parseFeed(r.text, r.url);
    working.push(f);
    console.log(`- ${f} works, ${items.length} items${items[0] ? `, newest: "${items[0].title}" (${items[0].date ?? 'no date'})` : ''}`);
  } catch {}
}
if (!working.length) console.log('None found. Use type "page" with a linkPattern that matches the news links below.');
const site = new URL(page.url).host;
const links = [...new Set([...page.text.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)].map((m) => { try { return new URL(m[1], page.url).href; } catch {} }))].filter((l) => l && /^https?:/.test(l));
const social = links.filter((l) => /(instagram|facebook|youtube|linkedin|x|twitter|tiktok)\.com\/./.test(l));
console.log(`\n## Social media links\n\n${social.map((l) => `- ${l}`).join('\n') || 'None found.'}`);
console.log(`\n## Links on the same site\n\n${links.filter((l) => new URL(l).host === site && !/\.(css|js|png|jpe?g|svg|ico|woff2?)(\?|$)/.test(l)).slice(0, 60).map((l) => `- ${l}`).join('\n')}`);
