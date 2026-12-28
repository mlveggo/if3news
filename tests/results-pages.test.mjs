import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { findings, pageLines, readSeen, resultsIssue } from '../scripts/lib/results-pages.mjs';

const run = promisify(execFile);
const medals = { id: 'swe', name: 'SWE3F', url: 'https://a.test/', lines: '^(guld|silver|brons)\\b' };
const at = (text, url = 'https://a.test/x/') => ({ text, url });
const season = (year, ...rows) => `<h2>${year}</h2><p>DAM<br />${rows.join('<br>')}</p>`;
const fresh = (page, before, after) => { const old = new Set(findings(page, at(before)).map((f) => f.id)); return findings(page, at(after)).filter((f) => !old.has(f.id)); };

test('results pages: text is read line by line, without scripts and comments', () =>
  assert.deepEqual(pageLines('<head><title>x</title></head><script>Guld - no</script><!-- Guld - no --><p>Guld -\n <b>Ann</b> &amp; Bo</p><td>1</td><td>Cy</td>'), ['Guld - Ann & Bo', '1', 'Cy']));
test('results pages: a new season is found, also when the same person wins again', () => {
  const y2026 = season(2026, 'Guld - Ann, Club A', 'Silver - Bo, Club B');
  assert.equal(fresh(medals, y2026, y2026).length, 0);
  assert.equal(fresh(medals, y2026, season(2027, 'Guld - Ann, Club A', 'Silver - Cy, Club C') + y2026).length, 2);
  assert.equal(fresh(medals, y2026, `<p>News: tickets for sale</p>${y2026}<footer>New menu</footer>`).length, 0, 'other changes on the page do not count');
  assert.equal(fresh(medals, y2026, season(2026, 'Silver - Bo, Club B', 'Guld - Ann, Club A')).length, 0, 'the order does not matter');
});
test('results pages: links and feeds', () => {
  const links = { id: 'l', name: 'L', url: 'https://a.test/', links: '/worlds/.' };
  assert.deepEqual(findings(links, at('<a href="/worlds">All</a><a href="/worlds/2027"></a><a href="/worlds/2027#men">Men</a><a href="/news">News</a>')).map((f) => f.url), ['https://a.test/worlds/2027']);
  const feed = { id: 'f', name: 'F', url: 'https://a.test/', feed: 'funktionel fitness' };
  assert.deepEqual(findings(feed, at('<rss><channel><item><title>DM i Funktionel Fitness</title><link>/1</link></item><item><title>Dans</title><link>/2</link></item></channel></rss>')).map((f) => f.url), ['https://a.test/1']);
});
test('results issue: says how many, remembers them, and never repeats names from a page', () => {
  const found = findings(medals, at(season(2027, 'Guld - Ann Under Arton, Club A', 'Silver - Bo, Club B')));
  const issue = resultsIssue(medals, found);
  assert.equal(issue.title, '[Results] SWE3F: 2 new lines');
  assert.doesNotMatch(issue.title + issue.body, /Ann|Arton|Club/);
  assert.deepEqual(readSeen(issue.body), found.map((f) => f.id));
  assert.deepEqual(readSeen('no marker'), []);
});
test('results issue: link titles cannot open HTML or notify anyone, and long lists are cut', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `${i}`.padStart(10, '0'), title: '<img src=x> @someone', url: `https://a.test/${i}` }));
  const { body } = resultsIssue(medals, many);
  assert.doesNotMatch(body, /<img|@someone/);
  assert.match(body, /- and 2 more/);
  assert.equal(readSeen(body).length, 12);
});

test('results check: one issue per page with news, never twice, and a broken page does not stop the rest', async () => {
  const issues = [], pages = { '/a': season(2026, 'Guld - Ann, A'), '/b': '<p>We moved</p>' };
  const server = createServer(async (req, res) => {
    if (req.url === '/robots.txt') return res.end('User-agent: *\nDisallow: /secret');
    if (pages[req.url]) return res.end(pages[req.url]);
    if (req.url.startsWith('/repos/o/r/issues')) {
      if (req.method === 'GET') return res.end(JSON.stringify(req.url.includes('labels=data') ? issues : []));
      let b = ''; for await (const c of req) b += c;
      issues.push(JSON.parse(b)); res.statusCode = 201; return res.end('{}');
    }
    res.statusCode = 404; res.end();
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const host = `http://127.0.0.1:${server.address().port}`, dir = await mkdtemp(join(tmpdir(), 'res-'));
  const seenFile = join(dir, 'seen.json'), pagesFile = join(dir, 'pages.json');
  await writeFile(seenFile, '{}');
  await writeFile(pagesFile, JSON.stringify([{ ...medals, id: 'blocked', name: 'Blocked', url: `${host}/secret` }, { ...medals, id: 'moved', name: 'Moved', url: `${host}/b` }, { ...medals, url: `${host}/a` }]));
  const env = { ...process.env, NO_PROXY: '*', no_proxy: '*', RESULTS_PAGES_FILE: pagesFile, RESULTS_SEEN_FILE: seenFile, FETCH_GAP: '0', GITHUB_API_URL: host, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' };
  const go = (...args) => run('node', ['scripts/check-results.mjs', ...args], { env }).catch((e) => e);
  try {
    const first = await go('--save');
    assert.equal(first.code, 1, 'a page that cannot be read makes the run fail, so it is noticed');
    assert.match(first.stdout, /Blocked: robots\.txt does not allow/);
    assert.match(first.stdout, /Moved: the page loaded, but no results were recognised/);
    assert.deepEqual(Object.keys(JSON.parse(await readFile(seenFile, 'utf8'))), ['swe']);
    await go('--open');
    assert.equal(issues.length, 0, 'what was saved is not new');
    pages['/a'] = season(2027, 'Guld - Ann, A', 'Silver - Bo, B') + pages['/a'];
    await go('--open'); await go('--open');
    assert.deepEqual(issues.map((i) => i.title), ['[Results] SWE3F: 2 new lines']);
  } finally { server.close(); }
});

test('results pages file: official pages we may read, each with one way to recognise results', async () => {
  const read = async (f) => JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
  const pages = await read('results-pages'), seen = await read('results-seen');
  assert.deepEqual(Object.keys(seen), pages.map((p) => p.id), 'run "npm run check:results -- --save" after adding a page');
  for (const p of pages) {
    assert.equal(new URL(p.url).protocol, 'https:');
    assert.doesNotMatch(new URL(p.url).host, /circle21|competitioncorner|knownandknowable/, 'only linked, never read');
    const ways = ['lines', 'links', 'feed'].filter((k) => p[k]);
    assert.equal(ways.length, 1, p.id);
    new RegExp(p[ways[0]], 'iu');
    assert.match(seen[p.id], /^[0-9a-f]{10}( [0-9a-f]{10})*$/, p.id);
  }
});
