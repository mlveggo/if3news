// Checks every enabled source in data/sources.json and opens one GitHub issue
// per new item. Nothing is published from here: an editor has to write the
// summary and add the "approved" label.
//   npm run collect            prints what it would do
//   npm run collect -- --open  opens the issues (needs GITHUB_TOKEN)
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUrl, extractLinks, parseFeed } from './lib/feeds.mjs';
import { politeGet } from './lib/http.mjs';
import { CATEGORIES, collectedIssue, hash, ORIGINS, readMarker, REGIONS } from './lib/submissions.mjs';

const MAX_AGE_DAYS = 21, MAX_PER_SOURCE = 8;
const open = process.argv.includes('--open');
const file = process.env.SOURCES_FILE ?? new URL('../data/sources.json', import.meta.url);
const sources = JSON.parse(await readFile(file, 'utf8')).filter((s) => s.enabled);
const api = process.env.GITHUB_API_URL ?? 'https://api.github.com', repo = process.env.GITHUB_REPOSITORY;

async function gh(path, init = {}) {
  const res = await fetch(`${api}/repos/${repo}${path}`, { ...init, headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Skip what is already published, and what has been collected before.
const known = new Set();
const stories = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../content/articles/', import.meta.url));
for (const f of (await readdir(stories)).filter((f) => f.endsWith('.md'))) {
  const url = (await readFile(join(stories, f), 'utf8')).match(/^sourceUrl: *["']?([^\s"']+)/m)?.[1];
  if (url) known.add(hash(url));
}
if (open && sources.length) {
  for (let page = 1; ; page++) {
    const issues = await gh(`/issues?labels=collected&state=all&per_page=100&page=${page}`);
    for (const i of issues) known.add(readMarker(i.body));
    if (issues.length < 100) break;
  }
}

if (!sources.length) console.log('No enabled sources in data/sources.json.');
let failed = 0;
for (const s of sources) {
  try {
    if (!(s.origin in ORIGINS) || !(s.category in CATEGORIES) || !(s.region in REGIONS)) throw new Error('origin, category or region is not a known value');
    const gap = Number(process.env.FETCH_GAP ?? 3000);
    const page = await politeGet(s.url, { gap });
    const items = s.type === 'rss' ? parseFeed(page.text, page.url) : extractLinks(page.text, page.url, s.linkPattern);
    if (!items.length) console.log(`::warning::${s.name}: the page loaded but no items were found. Its layout may have changed.`);
    const oldest = new Date(Date.now() - MAX_AGE_DAYS * 864e5).toISOString().slice(0, 10);
    const fresh = [];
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
    for (const i of fresh) {
      if (open) {
        await gh('/issues', { method: 'POST', body: JSON.stringify(collectedIssue(i, s)) });
        await new Promise((r) => setTimeout(r, Number(process.env.FETCH_GAP ?? 1500)));
      }
      console.log(`${open ? 'Queued' : 'New'}: ${s.name}: ${i.title}  ${i.url}`);
    }
    console.log(`${s.name}: ${items.length} found, ${fresh.length} new`);
  } catch (e) {
    failed++;
    console.log(`::error::${s.name}: ${String(e.message).replace(/\s+/g, ' ')}`);
  }
}
if (failed) process.exitCode = 1;
