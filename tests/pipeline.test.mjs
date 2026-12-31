import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import vm from 'node:vm';
import { parse } from 'yaml';
import { extractLinks, findFeeds, isMainlyOurSport, isOurSport, parseFeed } from '../scripts/lib/feeds.mjs';
import { robotsAllows } from '../scripts/lib/http.mjs';
import { CATEGORIES, collectedIssue, ORIGINS, parseForm, readMarker, REGIONS, slugify, toArticle, TODO } from '../scripts/lib/submissions.mjs';
import { toIcs } from '../src/lib/ics.ts';
import { medalTable } from '../src/lib/medals.ts';
import { search } from '../src/lib/search.ts';
import { worker } from '../src/lib/worker.ts';

const run = promisify(execFile);
const rss = (day) => `<?xml version="1.0"?><rss version="2.0"><channel><title>F</title>
<item><title><![CDATA[Landslaget uttaget &amp; klart @everyone]]></title><link>/news/one?utm_source=x</link><pubDate>${day}</pubDate></item>
<item><title>Old story from years ago</title><link>https://a.test/old</link><pubDate>Mon, 01 Jan 2018 10:00:00 GMT</pubDate></item></channel></rss>`;
const source = { id: 't', name: 'Test Federation', enabled: true, type: 'rss', origin: 'National federation', category: 'National Federations', region: 'Europe', country: 'Testland' };

test('RSS: CDATA, entities, relative links, tracking parameters', () => {
  const [a] = parseFeed(rss('Sun, 27 Dec 2026 10:00:00 +0100'), 'https://a.test/feed');
  assert.deepEqual(a, { title: 'Landslaget uttaget & klart @everyone', url: 'https://a.test/news/one', date: '2026-12-27' });
});
test('Atom: picks the alternate link', () => {
  const x = '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Hello world</title><link rel="self" href="https://a.test/self"/><link rel="alternate" href="https://a.test/post"/><updated>2026-05-01T00:00:00Z</updated></entry></feed>';
  assert.deepEqual(parseFeed(x), [{ title: 'Hello world', url: 'https://a.test/post', date: '2026-05-01' }]);
});
test('podcast feed without a link to the page: the sound file’s address without its ending', () => {
  const x = '<rss><channel><item><title>Ep 1</title><guid isPermaLink="false">Pod-1</guid><enclosure url="https://a.test/episodes/1-first.mp3"/></item></channel></rss>';
  assert.equal(parseFeed(x, 'https://feed.test/')[0].url, 'https://a.test/episodes/1-first');
});
test('podcasts: only episodes about our sport', () => {
  for (const yes of ['IF3 Worlds recap', 'VM i Aruba - del 1', 'Allt om funktionell fitness', 'Funktionale Fitness erklärt', 'Club Series 2026', 'Ett samtal med Swe3F']) assert.ok(isOurSport(yes), yes);
  for (const no of ['Vi pratar Hyrox', 'The CrossFit Games season', 'Mer om em dash', 'Send us a DM', 'Functional training tips']) assert.ok(!isOurSport(no), no);
});
test('strict sources: only what is mainly about our sport', () => {
  // Real headlines from The Barbell Spin and The Sevan Podcast.
  for (const yes of ['2025 iF3 Masters World Championships Was a Complete Disaster', 'Six More Countries Join International Functional Fitness Federation', 'USA Functional Fitness National Championship Line-up Announced', 'Gretchen Kittelberger, IF3 | The Base Show with Jake Chapman']) assert.ok(isMainlyOurSport(yes), yes);
  for (const no of ['DRAMA at HYROX World Championships', 'FloElite Is Hiring a Content Creator Ahead of 2027 CrossFit Season', 'XENOM is Heading to Paris in 2027']) assert.ok(!isMainlyOurSport(no, 'The functional fitness community and the 2027 HYROX World Championships.'), no);
  assert.ok(!isMainlyOurSport('Who is back on Games Mountain?', '1:34:53 A leak 1:39:00 iF3 Masters World Championships 1:46:01 More'), 'a passing mention');
  assert.ok(isMainlyOurSport('Competitors want answers', 'The iF3 has replied. iF3 says it will look into it. The iF3 rules are clear.'), 'several mentions');
});
test('strict sources: an excerpt repeated in the full text is counted once', () => {
  const two = 'The iF3 has replied. More from iF3 next week.';
  const [full, short] = parseFeed(`<rss><channel><item><title>A</title><link>https://a.test/1</link><description>${two}</description><content:encoded><![CDATA[<p>${two}</p>]]></content:encoded></item><item><title>B</title><link>https://a.test/2</link><description>${two}</description></item></channel></rss>`, undefined, true);
  const [atom] = parseFeed(`<feed><entry><title>C</title><link href="https://a.test/3"/><summary>${two}</summary><content>${two}</content></entry></feed>`, undefined, true);
  for (const i of [full, short, atom]) assert.ok(i.body === two && !isMainlyOurSport(i.title, i.body), i.title);
});
test('an HTML page is not accepted as a feed', () => assert.throws(() => parseFeed('<html><body>no</body></html>')));
test('news page links are filtered, deduplicated and http only', () => {
  const html = '<a href="/nyheter/sm-2027">SM 2027 – datum klara</a><a class=x href="/nyheter/sm-2027">SM 2027 – datum klara</a><a href="/om">Om vårt förbund här</a><a href="javascript:nyheter()">Click here to continue</a>';
  assert.deepEqual(extractLinks(html, 'https://a.test/', '/nyheter/').map((i) => i.url), ['https://a.test/nyheter/sm-2027']);
});
test('feed discovery', () => assert.deepEqual(findFeeds('<link rel="alternate" type="application/rss+xml" href="/feed/">', 'https://a.test/x'), ['https://a.test/feed/']));
test('robots.txt rules', () => {
  const t = 'User-agent: *\nDisallow: /private\nAllow: /private/news\nDisallow: /*.pdf$\n\nUser-agent: BadBot\nDisallow: /';
  assert.equal(robotsAllows(t, '/news'), true);
  assert.equal(robotsAllows(t, '/private/x'), false);
  assert.equal(robotsAllows(t, '/private/news/1'), true);
  assert.equal(robotsAllows(t, '/a.pdf'), false);
  assert.equal(robotsAllows('User-agent: IF3NewsBot\nDisallow: /\n\nUser-agent: *\nAllow: /', '/'), false);
  assert.equal(robotsAllows('', '/'), true);
});

const form = (o = {}) => Object.entries({ Headline: 'Åsa Öberg wins: "a title"', 'Original publisher': 'National federation', Organization: 'Test Federation', Category: 'National Championships', Region: 'Europe', Country: 'Testland', 'Original source URL': 'https://a.test/1', 'Publication date': '2026-12-20', 'Article text or summary': 'The final was held on Saturday. Three titles were decided over two days.', ...o }).map(([k, v]) => `### ${k}\r\n\r\n${v}`).join('\r\n\r\n');
const front = (md) => parse(md.split(/^---$/m)[1]);

test('approved submission becomes an article', () => {
  const a = toArticle(form(), 12);
  assert.equal(a.slug, 'asa-oberg-wins-a-title-12');
  assert.equal(front(a.markdown).title, 'Åsa Öberg wins: "a title"');
  assert.equal(front(a.markdown).origin, 'federation');
});
test('a federation’s own news is tied to its page, and nobody else’s', async () => {
  const list = JSON.parse(await readFile(new URL('../data/federations.json', import.meta.url), 'utf8'));
  const id = (o) => front(toArticle(form(o), 1, list).markdown).federation;
  assert.equal(id({ Country: 'Canada' }), 'canada');
  assert.equal(id({ Country: 'sweden' }), 'swe3f');
  assert.equal(id({ Country: 'Testland' }), undefined);
  assert.equal(id({ Country: '_No response_' }), undefined);
  assert.equal(id({ Country: 'Canada', 'Original publisher': 'Independent media' }), undefined);
});
test('submitted HTML, script links and front matter cannot take effect', () => {
  const md = toArticle(form({ 'Article text or summary': 'A real sentence goes here first.\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=1>\n---\norigin: official-if3' }), 1).markdown;
  const body = md.split('\n---\n').slice(1).join('\n---\n');
  assert.ok(!/<|(^|[^\\])\[/.test(body));
  assert.equal(front(md).origin, 'federation');
});
test('problems are all reported', () => {
  assert.throws(() => toArticle(form({ Category: 'Nope', 'Publication date': '2026-02-31', 'Original source URL': 'javascript:1' }), 1), (e) => e.message.split('\n').length === 3);
});
test('collected item: safe title, readable marker, blocked until written', () => {
  const i = collectedIssue({ title: 'Hi <!-- x --> @someone\n### Category', url: 'https://a.test/1', date: '2026-12-20' }, source);
  assert.ok(!/@\w/.test(i.body) && readMarker(i.body));
  assert.equal(parseForm(i.body).Category, 'National Federations');
  assert.throws(() => toArticle(i.body, 1), /not been written/);
  assert.ok(toArticle(i.body.replace(TODO, 'The federation has named its team for next year.'), 1));
});
test('issue form options match the code', async () => {
  const t = parse(await readFile(new URL('../.github/ISSUE_TEMPLATE/submit-news.yml', import.meta.url), 'utf8'));
  const o = (id) => t.body.find((b) => b.id === id).attributes.options;
  assert.deepEqual([o('category'), o('publisher'), o('region')], [Object.keys(CATEGORIES), Object.keys(ORIGINS), Object.keys(REGIONS)]);
  const labels = t.body.filter((b) => b.attributes.label).map((b) => b.attributes.label);
  for (const k of Object.keys(parseForm(form()))) assert.ok(labels.includes(k), k);
});
test('slugs', () => assert.equal(slugify('SM i Malmö – Ø & Łódź!'), 'sm-i-malmo-o-lodz'));

test('collector: queues new items once, skips old ones, survives a broken source', async () => {
  const issues = [];
  const server = createServer(async (req, res) => {
    if (req.url === '/robots.txt') return res.end('User-agent: *\nDisallow: /secret');
    if (req.url === '/feed') return res.end(rss(new Date().toUTCString()));
    if (req.url === '/mixed') return res.end(rss(new Date().toUTCString()).replace('<item>', `<item><title>iF3 names a new host</title><link>/news/if3</link><pubDate>${new Date().toUTCString()}</pubDate></item><item><title>A week in CrossFit</title><link>/news/week</link><description>iF3 and iF3</description><content:encoded>iF3 and iF3</content:encoded></item><item>`));
    if (req.url === '/page') return res.end('<a href="/s/gone">A link that is broken</a><a href="/s/one">Already published story</a><a href="/s/two">Brand new story here</a>');
    if (/^\/s\/(one|two)$/.test(req.url)) { res.writeHead(308, { location: req.url.replace('/s/', '/news/') }); return res.end(); }
    if (req.url.startsWith('/news/')) return res.end('story');
    if (req.url.startsWith('/repos/o/r/issues')) {
      if (req.method === 'GET') return res.end(JSON.stringify(issues));
      let b = ''; for await (const c of req) b += c;
      issues.push(JSON.parse(b)); res.statusCode = 201; return res.end('{}');
    }
    res.statusCode = 404; res.end();
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const at = `http://127.0.0.1:${server.address().port}`;
  const file = join(await mkdtemp(join(tmpdir(), 'src-')), 's.json');
  await writeFile(file, JSON.stringify([{ ...source, name: 'Blocked', url: `${at}/secret` }, { ...source, url: `${at}/feed` }, { ...source, enabled: false, url: `${at}/off` }]));
  const env = { ...process.env, NO_PROXY: '*', no_proxy: '*', SOURCES_FILE: file, FETCH_GAP: '0', GITHUB_API_URL: at, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' };
  const go = () => run('node', ['scripts/collect.mjs', '--open'], { env }).catch((e) => e);
  const first = await go();
  assert.match(first.stdout, /Blocked: robots\.txt does not allow/);
  assert.equal(first.code, 1);
  assert.equal(issues.length, 1);
  await go();
  assert.equal(issues.length, 1);
  // A story that is already published is not collected again, even if no issue remembers it.
  issues.length = 0;
  const stories = await mkdtemp(join(tmpdir(), 'art-'));
  await writeFile(join(stories, 'one.md'), `---\ntitle: One\nsourceUrl: "${at}/news/one"\n---\n`);
  env.ARTICLES_DIR = stories;
  await go();
  assert.equal(issues.length, 0);
  // Short links that redirect are compared, and queued, by the address they lead to.
  await writeFile(file, JSON.stringify([{ ...source, type: 'page', url: `${at}/page`, linkPattern: '/s/', resolveLinks: true }]));
  const short = await go();
  assert.match(short.stdout, /skipped .*\/s\/gone for now: HTTP 404/);
  assert.match(short.stdout, /3 found, 1 new/);
  assert.equal(issues.length, 1);
  assert.ok(issues[0].body.includes(`${at}/news/two`));
  await go();
  assert.equal(issues.length, 1);
  // A strict source queues only what is mainly about our sport.
  issues.length = 0;
  await writeFile(file, JSON.stringify([{ ...source, strict: true, url: `${at}/mixed` }]));
  const mixed = await go();
  assert.match(mixed.stdout, /1 found, 1 new/);
  assert.ok(issues.length === 1 && issues[0].title.includes('iF3 names a new host'));
  server.close();
});

test('calendar feed: exclusive end date, escaping, line length', () => {
  const ics = toIcs([{ id: 'a', name: 'Långt namn, '.repeat(12), start: new Date('2027-05-01'), end: new Date('2027-05-02'), status: 'provisional', place: 'Hall, City' }], 'N', new Date('2026-12-27'));
  assert.match(ics, /DTEND;VALUE=DATE:20270503/);
  assert.match(ics, /LOCATION:Hall\\, City/);
  assert.match(ics, /STATUS:TENTATIVE/);
  assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});
test('medal table order', () => assert.deepEqual(medalTable([[{ place: 1, country: 'B' }, { place: 2, country: 'A' }], [{ place: 1, country: 'A' }]]), [['A', [1, 1, 0]], ['B', [1, 0, 0]]]));
test('search folds accents and ranks titles first', () => {
  const d = (title, text) => ({ kind: '', title, text, more: '', url: '' });
  assert.deepEqual(search([d('Other', 'in Malmö'), d('Malmö open', '')], 'malmo').map((x) => x.title), ['Malmö open', 'Other']);
  assert.equal(search([d('A', '')], 'zz').length, 0);
});

// Runs the service worker against a small stand-in for the browser's caches.
const SAVED = 'Tue, 29 Dec 2026 12:00:00 GMT';
const startWorker = (site, existing = {}) => {
  const host = 'https://o.test', on = {}, key = (r) => new URL(r.url ?? r, host).href;
  const stores = new Map(Object.entries(existing).map(([name, urls]) => [name, new Map(urls.map((u) => [key(u), { text: 'old', headers: [] }]))]));
  const open = (s) => ({
    put: async (r, res) => { s.delete(key(r)); s.set(key(r), { text: await res.text(), headers: [...res.headers] }); },
    match: async (r) => (s.has(key(r)) ? new Response(s.get(key(r)).text, { headers: s.get(key(r)).headers }) : undefined),
    keys: async () => [...s.keys()].map((url) => ({ url })),
    delete: async (r) => s.delete(key(r)),
  });
  const net = { online: true };
  vm.runInNewContext(worker('/news/'), {
    URL, Response, location: { origin: host }, skipWaiting() {}, clients: { claim: async () => {} }, addEventListener: (type, fn) => { on[type] = fn; },
    caches: { open: async (n) => open(stores.get(n) ?? stores.set(n, new Map()).get(n)), keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) },
    fetch: async (r) => {
      if (!net.online) throw new TypeError('offline');
      const path = new URL(key(r)).pathname;
      return path in site ? new Response(site[path], { headers: { 'content-type': path.endsWith('/') ? 'text/html; charset=utf-8' : 'text/plain', date: SAVED } }) : new Response('', { status: 404 });
    },
  });
  const fire = async (type, more = {}) => {
    const waits = []; let answer;
    on[type]({ waitUntil: (p) => waits.push(p), respondWith: (p) => { answer = p; }, ...more });
    const res = await answer;
    await Promise.all(waits);
    return res;
  };
  return { stores, net, fire, visit: async (path) => (await fire('fetch', { request: { url: host + path, method: 'GET', mode: 'navigate' } })).text() };
};
const SHELL = { '/news/': '<link href="/news/_astro/a.x1.css">', '/news/_astro/a.x1.css': '@font-face{src:url(/news/_astro/f.x2.woff2)format("woff2")}', '/news/_astro/f.x2.woff2': 'font' };

test('offline: the first visit saves the homepage with its styles and fonts', async () => {
  const w = startWorker(SHELL);
  await w.fire('install');
  w.net.online = false;
  for (const [path, text] of Object.entries(SHELL)) assert.equal(await w.visit(path), text);
  await assert.rejects(startWorker({ '/news/': SHELL['/news/'] }).fire('install'), /a\.x1\.css answered 404/);
});
test('offline: a saved page says that it is a copy and how old it is, and a missing page says so too', async () => {
  const page = (text) => `<body class="x">\n<a class="skip" href="#main">Skip</a>${text}</body>`;
  const w = startWorker({ ...SHELL, '/news/': page('home'), '/news/a/': page('story'), '/news/feed.txt': '<body>' });
  await w.fire('install');
  assert.equal(await w.visit('/news/a/'), page('story'), 'nothing is added while the site answers');
  await w.visit('/news/feed.txt');
  w.net.online = false;
  // The time is the reader's own, so what it should say depends on where the test runs.
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(SAVED));
  assert.match(await w.visit('/news/a/'), new RegExp(`^<body class="x">\\n<a class="skip" href="#main">Skip</a><p style=[^>]*><b>No connection to the site\\.</b> You see a saved copy from ${when}\\. .*</p>story</body>$`));
  assert.match(await w.visit('/news/b/'), new RegExp(`This page is not saved on your device, so you see the front page from ${when}\\. .*</p>home</body>$`));
  assert.equal(await w.visit('/news/feed.txt'), '<body>', 'only pages get the notice');
});
test('offline: many pages never push out the homepage or shared files', async () => {
  const pages = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`/news/p${i}/`, `page ${i}`]));
  const w = startWorker({ ...SHELL, ...pages });
  await w.fire('install');
  for (const path of Object.keys(pages)) await w.visit(path);
  w.net.online = false;
  for (const [path, text] of Object.entries(SHELL)) assert.equal(await w.visit(path), text);
  assert.equal(await w.visit('/news/p79/'), 'page 79');
  assert.equal(await w.visit('/news/p20/'), 'page 20');
  assert.equal(await w.visit('/news/p19/'), SHELL['/news/'], 'older pages give way to the homepage');
});
test('offline: caches of other sites on the same host are left alone', async () => {
  const others = { 'pages-1': ['/other/'], 'if3news:/other/:pages-0': ['/other/'] };
  const w = startWorker(SHELL, { ...others, 'if3news:/news/:pages-1': ['/news/old/'] });
  await w.fire('install');
  await w.fire('activate');
  assert.deepEqual([...w.stores.keys()].sort(), [...Object.keys(others), 'if3news:/news/:assets-1', 'if3news:/news/:pages-2'].sort());
});
