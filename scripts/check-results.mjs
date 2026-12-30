// Looks at the official results pages in data/results-pages.json and opens one
// GitHub issue per page with something new. Nothing is published from here.
//   npm run check:results            prints what is new
//   npm run check:results -- --open  opens the issues (needs GITHUB_TOKEN)
//   npm run check:results -- --save  remembers what is there now, in data/results-seen.json
import { readFile, writeFile } from 'node:fs/promises';
import { issuesWith, openIssue } from './lib/github.mjs';
import { politeGet } from './lib/http.mjs';
import { findings, readSeen, resultsIssue } from './lib/results-pages.mjs';
import { mistake, unreadable } from './lib/unreadable.mjs';

const open = process.argv.includes('--open'), save = process.argv.includes('--save');
const pagesFile = process.env.RESULTS_PAGES_FILE ?? new URL('../data/results-pages.json', import.meta.url);
const seenFile = process.env.RESULTS_SEEN_FILE ?? new URL('../data/results-seen.json', import.meta.url);
const pages = JSON.parse(await readFile(pagesFile, 'utf8')), saved = JSON.parse(await readFile(seenFile, 'utf8'));
const gap = Number(process.env.FETCH_GAP ?? 3000);

// Known: what was there when the file was saved, and all that earlier issues reported.
const seen = new Set(Object.values(saved).flatMap((ids) => ids.split(' ')));
if (open) for (const i of await issuesWith('data')) for (const id of readSeen(i.body)) seen.add(id);

const sites = await unreadable();
let failed = false;
const fail = (p, e) => {
  failed = true;
  console.log(`::error::${p.name}: ${String(e.message).replace(/\s+/g, ' ')}`);
};
for (const p of pages) {
  const ways = ['lines', 'links', 'feed'].filter((k) => p[k]);
  const problem = ways.length === 1 ? mistake(p.url, p[ways[0]], 'iu') : 'a page needs exactly one of lines, links and feed';
  if (problem) {
    fail(p, new Error(problem));
    continue;
  }
  let found, fresh;
  try {
    // A site can be down for a moment, so try twice.
    const page = await politeGet(p.url, { gap }).catch(() => politeGet(p.url, { gap: gap * 3 }));
    found = findings(p, page);
    if (!found.length && !p.feed) throw new Error('the page loaded, but no results were recognised. Its layout may have changed.');
    fresh = found.filter((f) => !seen.has(f.id));
    if (fresh.length > 3000) throw new Error(`${fresh.length} new lines is too many to be results. Its layout may have changed.`);
  } catch (e) {
    sites.missed(p, e);
    continue;
  }
  try {
    if (fresh.length && open) await openIssue(resultsIssue(p, fresh));
    saved[p.id] = found.map((f) => f.id).join(' ');
    console.log(`${p.name}: ${found.length} found, ${fresh.length} new`);
  } catch (e) {
    fail(p, e);
  }
}
if (save) await writeFile(seenFile, `{\n${pages.filter((p) => p.id in saved).map((p) => `  ${JSON.stringify(p.id)}: ${JSON.stringify(saved[p.id])}`).join(',\n')}\n}\n`);
if (await sites.done(pages.length) || failed) process.exitCode = 1;
