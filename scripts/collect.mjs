// Checks every enabled source in data/sources.json and opens one GitHub issue
// per new item. Nothing is published from here: an editor has to write the
// summary and add the "approved" label.
//   npm run collect            prints what it would do
//   npm run collect -- --open  opens the issues (needs GITHUB_TOKEN)
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUrl, extractLinks, isMainlyOurSport, isOurSport, parseFeed } from './lib/feeds.mjs';
import { issuesWith, openIssue } from './lib/github.mjs';
import { politeGet } from './lib/http.mjs';
import { CATEGORIES, collectedIssue, hash, ORIGINS, readMarker, REGIONS } from './lib/submissions.mjs';
import { mistake, unreadable } from './lib/unreadable.mjs';

const MAX_AGE_DAYS = 21, MAX_PER_SOURCE = 8;
const open = process.argv.includes('--open');
const file = process.env.SOURCES_FILE ?? new URL('../data/sources.json', import.meta.url);
const sources = JSON.parse(await readFile(file, 'utf8')).filter((s) => s.enabled);

// Skip what is already published, and what has been collected before.
const known = new Set();
const stories = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../content/articles/', import.meta.url));
for (const f of (await readdir(stories)).filter((f) => f.endsWith('.md'))) {
  const url = (await readFile(join(stories, f), 'utf8')).match(/^sourceUrl: *["']?([^\s"']+)/m)?.[1];
  if (url) known.add(hash(url));
}
if (open && sources.length) for (const i of await issuesWith('collected')) known.add(readMarker(i.body));

if (!sources.length) console.log('No enabled sources in data/sources.json.');
const sites = await unreadable();
let failed = false;
const fail = (s, e) => {
  failed = true;
  console.log(`::error::${s.name}: ${String(e.message).replace(/\s+/g, ' ')}`);
};
const wrong = (s) => {
  if (!(s.origin in ORIGINS) || !(s.category in CATEGORIES) || !(s.region in REGIONS)) return 'origin, category or region is not a known value';
  if (!['rss', 'page', 'podcast'].includes(s.type)) return 'type must be rss, page or podcast';
  if (s.type === 'page' && !s.linkPattern) return 'page sources need a linkPattern';
  return mistake(s.url, s.linkPattern);
};
for (const s of sources) {
  const problem = wrong(s);
  if (problem) {
    fail(s, new Error(problem));
    continue;
  }
  let found;
  const fresh = [];
  try {
    const gap = Number(process.env.FETCH_GAP ?? 3000);
    const page = await politeGet(s.url, { gap });
    const all = s.type === 'page' ? extractLinks(page.text, page.url, s.linkPattern) : parseFeed(page.text, page.url, s.type === 'podcast' || s.strict);
    const items = s.strict ? all.filter((i) => isMainlyOurSport(i.title, i.body)) : s.type === 'podcast' ? all.filter((i) => isOurSport(`${i.title} ${i.text}`)) : all;
    if (!all.length) console.log(`::warning::${s.name}: the page loaded but no items were found. Its layout may have changed.`);
    const oldest = new Date(Date.now() - MAX_AGE_DAYS * 864e5).toISOString().slice(0, 10);
    for (const i of items) {
      if (fresh.length === MAX_PER_SOURCE) break;
      if ((i.date && i.date < oldest) || known.has(hash(i.url))) continue;
      if (s.resolveLinks) {
        // Short links that redirect: use the address they lead to, which is the one our stories have.
        try {
          i.url = cleanUrl((await politeGet(i.url, { gap })).url);
        } catch (e) {
          console.log(`::warning::${s.name}: skipped ${i.url} for now: ${e.message}`);
          continue;
        }
        if (known.has(hash(i.url))) continue;
      }
      known.add(hash(i.url));
      fresh.push(i);
    }
    found = items.length;
  } catch (e) {
    sites.missed(s, e);
    continue;
  }
  try {
    for (const i of fresh) {
      if (open) {
        await openIssue(collectedIssue(i, s));
        await new Promise((r) => setTimeout(r, Number(process.env.FETCH_GAP ?? 1500)));
      }
      console.log(`${open ? 'Queued' : 'New'}: ${s.name}: ${i.title}  ${i.url}`);
    }
    console.log(`${s.name}: ${found} found, ${fresh.length} new`);
  } catch (e) {
    fail(s, e);
  }
}
if (await sites.done(sources.length) || failed) process.exitCode = 1;
