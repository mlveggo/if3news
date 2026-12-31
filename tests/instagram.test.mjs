import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { parse } from 'yaml';
import { altText, caption, cards, isRecent, whyNot } from '../src/lib/instagram.ts';
import { accountsFor, hashtagsFor, parseAccounts } from '../src/lib/tags.ts';
import { address, instagram, Refused } from '../scripts/lib/instagram-api.mjs';
import { postOrder, readLog } from '../scripts/lib/instagram-log.mjs';
import { storyNamed } from '../scripts/lib/story-history.mjs';

const run = promisify(execFile);
const KEY = 'EAAsecret' + 'x1Y2'.repeat(30), OLDER_KEY = 'IGAAsecret' + 'x1Y2'.repeat(30);
const BOT = { login: 'github-actions[bot]' }, HOME = 'https://a.test/';
const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
const story = (o = {}) => ({ title: 'Testland names its team', summary: 'Ten athletes will travel to the championships.', date: day(3), country: 'Testland', sourceName: 'Test Federation', ...o });

test('caption: headline, summary, source, address, independence and tags, within Instagram’s limits', () => {
  const s = story({ title: 'T'.repeat(140), summary: 'S'.repeat(320), media: { kind: 'podcast', language: 'sv', seconds: 6132 } });
  const text = caption(s, 'https://a.test/news/x/', Array.from({ length: 10 }, (_, i) => `${'a'.repeat(29)}${i}`), hashtagsFor(s));
  for (const part of ['T'.repeat(140), 'S'.repeat(320), 'Podcast in Swedish, 1 h 42 min', 'Source: Test Federation', 'tap the link in our profile, or go to a.test/news/x/\n', 'not run by IF3', `@${'a'.repeat(29)}0 @`, '#podcast']) assert.ok(text.includes(part), part);
  assert.ok(text.length <= 2200 && text.match(/#\w/g).length <= 5);
  assert.match(altText(s, HOME), /Podcast in Swedish, 1 h 42 min, from Test Federation\./);
});

const federations = [
  { id: 'testland', country: 'Testland', shortName: 'TST3F', social: [{ url: 'https://www.facebook.com/x' }, { url: 'https://www.instagram.com/testland.f3/' }] },
  { id: 'elsewhere', country: 'Elsewhere', shortName: 'F3', social: [{ url: 'https://www.instagram.com/elsewhere' }] },
  { id: 'quiet', country: 'Quietland', social: [] },
];
const known = parseAccounts([
  { name: 'IF3', also: ['Worlds'], handle: 'if3_test', proof: 'https://a.test/', checkedOn: '2026-12-29' },
  { name: 'A Show', handle: 'a_show', proof: 'https://a.test/', checkedOn: '2026-12-29' },
  { name: 'Zoë Ek', handle: 'zoe', person: 'champion', proof: 'https://a.test/', checkedOn: '2026-12-29' },
  { name: 'Al Berg', handle: 'al', person: 'champion', proof: 'https://a.test/', checkedOn: '2026-12-29' },
]);
test('tags: athletes, the show, the federations and IF3, depending on the story', () => {
  const tags = (o) => accountsFor(story({ country: undefined, ...o }), federations, known);
  assert.deepEqual(tags({ title: 'Testland wins at Worlds', summary: 'Al Berg beat Zoë Ek on a tie-break.' }), ['al', 'zoe', 'testland.f3', 'if3_test']);
  assert.deepEqual(tags({ federation: 'testland', title: 'New rules', body: 'Zoë Ek helped.' }), ['zoe', 'testland.f3']);
  assert.deepEqual(tags({ title: 'New episode', sourceName: 'A Show', organization: 'A Show' }), ['a_show']);
  assert.deepEqual(tags({ title: 'TST3F and Quietland agree' }), ['testland.f3']);
  // Our own name is not IF3's, part of a name is not the name, and a short name can belong to someone else.
  assert.deepEqual(tags({ title: 'A meeting', sourceName: 'IF3 News', organization: 'IF3 News', summary: 'Al Bergström and Zoë Eklund met at F3 Somewhere.' }), []);
});
const tagsIn = (body, o = {}) => accountsFor(story({ federation: 'testland', title: 'News', summary: 'Something happened.', body, ...o }), federations, known);
test('tags: no athlete is tagged in a story about a death, illness, injury, doping, sanction, abuse or crime', () => {
  for (const bad of [
    'died in hospital', 'has passed away', 'has passed **away** on Monday', 'has [passed](https://example.org/x) away', 'tested _positive_', 'passed\naway on Monday', 'was found dead last Friday', 'was killed in a car crash', 'is mourned by the federation', 'lost his life',
    'fell ill', 'has cancer', 'had a heart attack', 'suffered a mild stroke', 'collapsed after the final', 'was taken to a local hospital', 'had surgery',
    'was injured', 'is back after a reinjury', 'tore his left biceps', 'has a torn ACL', 'broke her wrist', 'has a broken collarbone', 'was badly hurt',
    'tested positive in a doping control', 'tested positive', 'returned a positive sample', 'failed a drug test', 'used a prohibited substance', 'joins an antidoping panel',
    'was suspended', 'got a four-year ban', 'was sanctioned', 'was sanctioned by IF3', 'was IF3-sanctioned', 'was doping-sanctioned', 'won the championship and was sanctioned', 'was disqualified', 'was DQ’d', 'was stripped of the title', 'was expelled', 'was fined', 'cheated',
    'was abused by a coach', 'reported harassment', 'was sexually assaulted', 'was accused of bullying',
    'was arrested', 'was charged with fraud', 'was convicted', 'went to the police', 'is in prison', 'is under investigation',
  ]) assert.deepEqual(tagsIn(`Al Berg ${bad}.`), ['testland.f3'], bad);
  for (const text of ['The sudden death of Al Berg', 'We remember the passing of Al Berg.', 'A workout for the late Al Berg.', 'Al Berg won.\n\nZoë Ek was disqualified.'])
    assert.deepEqual(tagsIn(text), ['testland.f3'], text);
  assert.deepEqual(tagsIn('Al Berg won.', { title: 'Champion disqualified' }), ['testland.f3'], 'the headline counts too');
});
test('tags: an ordinary story keeps its athletes when such a word means something else', () => {
  for (const fine of [
    'won in a dead heat', 'won in a **dead heat**', 'did 100 kg deadlifts and a dead hang', 'won by sudden death', 'won the sudden-death final', 'did death by burpees', 'met the deadline',
    'won an IF3-sanctioned event', 'won a sanctioned national championship', 'won a competition sanctioned by IF3', 'sits on the board for Event Operations & Sanctioning',
    'won the Assault Bike test', 'used a suspension trainer', 'works as a police officer', 'found the sport by accident', 'stole the show',
    'won the Skill test with unbroken double unders', 'broke her own world record', 'got 10 penalty points', 'raised her stroke rate', 'had the audience in suspense', 'is in charge of the team', 'grew accustomed to it', 'beat Tore Néill and Sue Diesen', 'joined the late entries',
  ]) assert.deepEqual(tagsIn(`Al Berg ${fine}.`), ['al', 'testland.f3'], fine);
});
test('tags: tagAthletes: false in a story turns athletes off, and nobody else', () => {
  assert.deepEqual(tagsIn('Al Berg talks about a hard year.'), ['al', 'testland.f3']);
  assert.deepEqual(tagsIn('Al Berg talks about a hard year.', { tagAthletes: false }), ['testland.f3']);
});
test('tags: hashtags fit the story, five at most', () => {
  assert.deepEqual(hashtagsFor(story({ country: 'South Korea' })), ['functionalfitness', 'if3', 'southkorea', 'functionalfitnessnews']);
  assert.ok(!hashtagsFor(story({ summary: 'Classes from beginners to masters.' })).includes('mastersathlete'), 'mentioned in passing');
  assert.deepEqual(hashtagsFor(story({ title: 'Masters Worlds', category: 'world-championships' })), ['functionalfitness', 'if3', 'worldchampionships', 'mastersathlete', 'testland']);
});
test('tags: the accounts in data/instagram.json are valid, and nobody is listed twice', async () => {
  assert.ok(parseAccounts(JSON.parse(await readFile(new URL('../data/instagram.json', import.meta.url), 'utf8'))).length);
  const one = { name: 'A', handle: 'a', proof: 'https://a.test/', checkedOn: '2026-12-29' };
  assert.throws(() => parseAccounts([one]));
  const two = { ...one, name: 'Aa', handle: 'aa' };
  assert.throws(() => parseAccounts([two, { ...two, name: 'Bb' }]), /listed twice/);
  assert.throws(() => parseAccounts([{ ...two, handle: '@aa' }]), /without @/);
});

test('nobody else is notified: @names in the story lose their sign', () => {
  const s = story({ title: 'Thanks @if3official', summary: 'Written by @someone, me@a.test.', sourceName: '@fed' });
  assert.ok(!/@\w/.test(caption(s, 'https://a.test/') + altText(s, HOME)));
});
test('alt text says what the picture says', () => {
  assert.match(altText(story({ date: '2026-11-18' }), HOME), /Testland · 18 November 2026\. Testland names its team\. Ten athletes/);
  assert.match(altText(story({ title: 'What now?' }), HOME), /What now\? Ten/);
  assert.match(altText(story(), HOME), /IF3 News, a\.test\. Independent\. Not run by IF3\.$/);
  assert.ok(altText(story({ summary: 'S'.repeat(2000) }), HOME).length <= 1000);
});
test('only old news and stories marked by the editor are held back', () => {
  assert.equal(whyNot(story({ title: 'Four-year doping ban after pairs competition' })), undefined);
  assert.match(whyNot(story({ instagram: false })), /instagram: false/);
  assert.match(whyNot(story({ date: day(61) })), /60 days/);
  assert.equal(whyNot(story({ date: day(300), instagram: true })), undefined);
  assert.ok(isRecent(day(59)) && !isRecent(day(61)));
});

// A stand-in for Instagram, GitHub and the site, with a real Git history of stories.
async function world(t) {
  const w = { issues: [], posts: [], containers: [], calls: [], pictures: new Set(), captions: true, status: 'FINISHED', key: KEY, accounts: [{ id: '178', username: 'test_account' }] };
  const server = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {}, [path, query = ''] = req.url.split('?');
    const send = (x, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (path.startsWith('/instagram/')) { res.writeHead(w.pictures.has(path.slice(11, -4)) ? 200 : 404, { 'content-type': 'image/jpeg' }); return res.end('jpg'); }
    if (path.startsWith('/repos/o/r/issues')) {
      const n = Number(path.split('/')[5]);
      if (req.method === 'GET') return send(w.issues);
      if (req.method === 'PATCH') return send(Object.assign(w.issues[n - 1], body));
      w.issues.push({ number: w.issues.length + 1, user: BOT, state: 'open', created_at: new Date().toISOString(), closed_at: null, ...body });
      return send(w.issues.at(-1), 201);
    }
    // Everything else is Instagram.
    w.calls.push(`${req.method} ${req.url}`);
    if (req.headers.authorization !== `Bearer ${w.key}`) return send({ error: { code: 190, message: `Malformed access token ${req.headers.authorization}` } }, 400);
    if (w.shy && (query === 'fields=permalink' || query.startsWith('fields=caption'))) return send({ error: { code: 2, is_transient: true, message: 'Try again later' } }, 503);
    if (w.refuse?.test(path)) return send({ error: { code: 4, error_subcode: 2207051, message: `Restricted ${KEY} and ${KEY.slice(0, 60)}` } }, 400);
    if (path === '/ig/me/assigned_instagram_accounts' && w.key === KEY) return send({ data: w.accounts });
    if (path === '/ig/me' && w.key === OLDER_KEY) return send({ data: [{ user_id: '178', username: 'test_account' }] });
    if (path === '/ig/178/media' && req.method === 'GET') return send({ data: w.posts.map((p) => ({ id: p.id, ...(w.captions && { caption: p.caption }) })) });
    if (path === '/ig/178/media') {
      const slug = body.image_url.match(/([^/]+)\.jpg$/)[1];
      if (w.down) return send({ error: { code: -1, is_transient: true, message: 'Try again later' } }, 503);
      if (w.refused?.[slug]?.code) return send({ error: w.refused[slug] }, 400);
      w.containers.push({ ...body, slug });
      return send({ id: String(w.containers.length) });
    }
    if (path === '/ig/178/media_publish') {
      // The log must already hold the story when it is published.
      w.logged = readLog(w.issues[0].body); w.sent = path;
      w.posts.unshift({ id: String(900 + w.posts.length), ...w.containers[body.creation_id - 1] });
      return w.lost ? send({ error: { code: -1, message: 'server error' } }, 500) : send({ id: w.posts[0].id });
    }
    if (query === 'fields=status_code') return send({ status_code: w.lost === 'published' && w.sent ? 'PUBLISHED' : w.refused?.[w.containers[path.split('/')[2] - 1].slug] ?? w.status });
    if (query === 'fields=permalink') return send({ permalink: `https://www.instagram.com/p/${path.split('/')[2]}/` });
    send({ error: { message: 'unknown path' } }, 404);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const at = `http://127.0.0.1:${server.address().port}`, dir = await mkdtemp(join(tmpdir(), 'ig-'));
  t.after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });
  const git = (args, ago = 0) => {
    const when = new Date(Date.now() - ago * 864e5).toISOString();
    return run('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@a.test', '-c', 'commit.gpgsign=false', ...args], { env: { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when } });
  };
  await git(['init', '-q']);
  /** Merges stories `ago` days ago. Their own date is older, as in real life. */
  w.merge = async (ago, list) => {
    for (const [slug, o] of Object.entries(list)) {
      const s = story({ title: `Story ${slug}`, ...o });
      await writeFile(join(dir, `${slug}.md`), `---\n${Object.entries(s).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join('\n')}\n---\n\nText of ${slug}.\n`);
      w.pictures.add(slug);
    }
    await git(['add', '-A']); await git(['commit', '-qm', 'stories'], ago);
  };
  w.git = git; w.dir = dir;
  w.go = async (args = ['--post'], more = {}) => {
    const env = { ...process.env, NO_PROXY: '*', no_proxy: '*', ARTICLES_DIR: dir, SITE_URL: at, BASE_PATH: '/', WAIT_SCALE: '0', INSTAGRAM_API_URL: `${at}/ig`, INSTAGRAM_FROM: day(5), INSTAGRAM_TOKEN: w.key, GITHUB_ACTIONS: 'true', GITHUB_API_URL: at, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't', GITHUB_STEP_SUMMARY: '', GITHUB_OUTPUT: '', ...more };
    const r = await run('node', ['scripts/instagram.mjs', ...args], { env }).catch((e) => e);
    const out = r.stdout + r.stderr;
    assert.ok(!out.includes(w.key.slice(0, 41)), 'the key is in the output');
    assert.ok(!JSON.stringify(w.issues).includes(w.key.slice(0, 41)), 'the key is in an issue');
    return { out, code: r.code ?? 0 };
  };
  w.at = at;
  w.titles = () => w.posts.map((p) => p.caption.split('\n')[0]).reverse();
  return w;
}

test('posts new stories once, oldest first, three a day', async (t) => {
  const w = await world(t);
  await w.merge(20, { ancient: {} });
  await w.merge(2, { b: {}, a: {}, off: { instagram: false }, draft: { draft: true } });
  await w.merge(1, { c: {}, d: {} });
  const first = await w.go();
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(w.titles(), ['Story a', 'Story b', 'Story c']);
  assert.match(first.out, /Not posted: "Story off", because the story says "instagram: false"/);
  assert.match(first.out, /Waits for another day.*Story d/);
  assert.ok(!/ancient|draft/.test(first.out));
  assert.match(w.containers[0].image_url, /\/instagram\/a\.jpg$/);
  assert.match(w.containers[0].caption, /\/news\/a\//);
  assert.match(w.containers[0].alt_text, /Story a/);
  assert.ok('c' in w.logged, 'written down before it is published');
  assert.equal(w.issues[0].state, 'closed');
  assert.match(w.issues[0].body, /\[posted\]\(https:\/\/www\.instagram\.com\/p\/900\/\) <!-- a -->/);
  assert.ok(!w.calls.some((c) => /token|secret/.test(c)), 'the key is never part of an address');

  await w.go();
  assert.equal(w.posts.length, 3, 'the limit counts what was posted earlier the same day');
  // The next day the last one follows, even when Instagram does not show captions.
  w.captions = false;
  w.issues[0].body = w.issues[0].body.replaceAll(`- ${day(0)}`, `- ${day(1)}`);
  await w.go();
  await w.go();
  assert.deepEqual(w.titles(), ['Story a', 'Story b', 'Story c', 'Story d']);
});

/** Asks for the order of the cards, as the build does. */
const order = (w, url = w.at) => run('node', ['scripts/instagram-order.mjs'], { env: { ...process.env, ARTICLES_DIR: w.dir, NO_PROXY: '*', no_proxy: '*', GITHUB_API_URL: url, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' } });

test('after a post, the page for readers from Instagram gets the order of the account', async (t) => {
  const w = await world(t), output = join(w.dir, '..', `${w.dir.split(/[\\/]/).at(-1)}.txt`);
  t.after(() => rm(output, { force: true }));
  await writeFile(output, '');
  await w.merge(2, { a: {}, b: {} });
  await w.go(['--post'], { GITHUB_OUTPUT: output });
  assert.match(await readFile(output, 'utf8'), /^(posted=true\n){2}$/, 'the site is published again');
  await writeFile(output, '');
  await w.go(['--post'], { GITHUB_OUTPUT: output });
  assert.equal(await readFile(output, 'utf8'), '', 'nothing was posted, so nothing changed');

  // Someone else’s issue is not our log.
  w.issues.unshift({ ...w.issues[0], number: 0, user: { login: 'someone' }, body: w.issues[0].body.replaceAll('<!-- a -->', '<!-- fake -->') });
  assert.equal((await order(w)).stdout, 'INSTAGRAM_ORDER=b a\n');
  assert.match(w.issues[1].body, /^- \d{4}-\d\d-\d\d \d\d:\d\d UTC \[Story b\]/m, 'the log has the time');
  // A story that got a new name keeps its place.
  await rename(join(w.dir, 'b.md'), join(w.dir, 'better.md'));
  await w.git(['add', '-A']); await w.git(['commit', '-qm', 'rename']);
  assert.equal((await order(w)).stdout, 'INSTAGRAM_ORDER=better a\n');
  const down = await order(w, `${w.at}/down`);
  assert.equal(down.stdout, '');
  assert.match(down.stderr, /::warning::.*goes by date/);

  // Only posts that Instagram confirmed count.
  const log = (...lines) => lines.map(([s, what = 'posted']) => `- 2027-01-01 [Story](https://a.test/): ${what} <!-- ${s} -->`).join('\n'), unsure = '**check by hand**';
  assert.deepEqual(postOrder(log(['new', unsure], ['b', unsure], ['a', '[posted](https://www.instagram.com/p/1/)'], ['b'])).map((p) => p.slug), ['a', 'b']);
  assert.deepEqual(Object.keys(readLog(log(['new', unsure]))), ['new'], 'it still counts when the site decides what to post');
});

test('a new story that takes over an old name does not get the other one’s place among the cards', async (t) => {
  const w = await world(t);
  const long = (x) => ({ summary: Array.from({ length: 60 }, (_, i) => `${x}${i}`).join(' ') });
  await w.merge(6, { b: long('one'), x: long('two'), d: long('three') });
  // b becomes c, and a new story takes the name b in the same commit.
  await rename(join(w.dir, 'b.md'), join(w.dir, 'c.md'));
  await w.merge(4, { b: long('four') });
  // x becomes y first, and the name is used again a day later.
  await rename(join(w.dir, 'x.md'), join(w.dir, 'y.md'));
  await w.merge(3, {});
  await w.merge(2, { x: long('five') });
  // The older lines in the log have no time. d is posted twice, and its latest post counts.
  const lines = [[`${day(0)} 00:00 UTC`, 'd'], [`${day(1)} 10:00 UTC`, 'b'], [`${day(1)} 09:59 UTC`, 'x'], [`${day(5)} 10:00 UTC`, 'b'], [day(5), 'x'], [day(5), 'd'], [day(5), 'gone']];
  w.issues.push({ number: 1, user: BOT, state: 'closed', body: `<!-- instagram-log -->\n${lines.map(([when, slug]) => `- ${when} [t](u): posted <!-- ${slug} -->\n`).join('')}` });
  assert.equal((await order(w)).stdout, 'INSTAGRAM_ORDER=d b x c y\n');

  const files = { 'c.md': { names: [['b.md', 0], ['c.md', 100]] }, 'e.md': { names: [['f.md', 0], ['e.md', 100]] } };
  assert.equal(storyNamed(files, 'b.md', 150), 'c.md', 'posted just after it was renamed');
  assert.equal(storyNamed(files, 'e.md', 50), undefined, 'the name was used later, by another story');
  assert.equal(storyNamed(files, 'e.md', 50, 150), 'e.md', 'some time that day');
});

test('cards for readers from Instagram: what is on the account comes first, however old, then other news', () => {
  const s = (id, o = {}) => ({ id, data: story(o) });
  const all = [s('note', { origin: 'notice' }), s('fresh'), s('off', { instagram: false }), s('posted-note', { origin: 'notice' }), s('chosen', { date: day(300), instagram: true }), s('just-too-old', { date: day(61) }), s('ancient', { date: day(300) })];
  const ids = (...args) => cards(all, ...args).map((x) => x.id);
  assert.deepEqual(ids(['just-too-old', 'gone', 'posted-note', 'fresh']), ['just-too-old', 'posted-note', 'fresh', 'chosen']);
  assert.deepEqual(ids(['']), ['fresh', 'chosen'], 'without the log');
  assert.deepEqual(ids(['ancient'], 2), ['ancient', 'fresh']);
  assert.deepEqual(ids(['ancient', 'just-too-old', 'fresh'], 2), ['ancient', 'just-too-old', 'fresh'], 'nothing on the account is left out');
});

test('older stories an editor has chosen follow after the new ones, latest news first, and only once', async (t) => {
  const w = await world(t);
  await w.merge(20, { x: { instagram: true, date: day(90) }, y: { instagram: true, date: day(25) }, z: { instagram: true, date: day(40) }, ancient: {} });
  await w.merge(1, { fresh: {} });
  const first = await w.go();
  assert.equal(first.code, 0, first.out);
  assert.deepEqual(w.titles(), ['Story fresh', 'Story y', 'Story z']);
  assert.match(first.out, /Waits for another day.*Story x/);
  assert.ok(!first.out.includes('ancient'));
  // The log is shortened when it gets long, but it never forgets a story that could be posted again.
  w.captions = false;
  w.issues[0].body = w.issues[0].body.replaceAll(`- ${day(0)}`, `- ${day(1)}`).replace(/^- /m, () => Array.from({ length: 200 }, (_, i) => `- ${day(1)} [t](u): posted <!-- filler-${i} -->\n`).join('') + '- ');
  const later = { INSTAGRAM_FROM: day(0) }; // so many posts later, the new story is no longer new
  await w.go(['--post'], later);
  await w.go(['--post'], later);
  assert.deepEqual(w.titles(), ['Story fresh', 'Story y', 'Story z', 'Story x']);
  const kept = Object.keys(readLog(w.issues[0].body));
  assert.ok(['x', 'y', 'z', 'fresh'].every((slug) => kept.includes(slug)) && kept.length === 153, String(kept.length));
});

test('a story already on the account is not posted again, even if the log is lost', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {} });
  await w.go();
  w.issues.length = 0;
  await w.go();
  assert.equal(w.posts.length, 1);
});

test('an unconfirmed post is left for a person, not tried again', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {} });
  Object.assign(w, { lost: 'yes', captions: false });
  const r = await w.go();
  assert.equal(r.code, 1);
  assert.match(r.out, /may not have been posted/);
  assert.match(w.issues[0].body, /check by hand/);
  await w.go();
  assert.equal(w.posts.length, 1);
  // If Instagram says it did go out, that is good enough.
  await w.merge(1, { b: {} });
  Object.assign(w, { lost: 'published', sent: undefined });
  assert.equal((await w.go()).code, 0);
  assert.match(w.issues[0].body, /Story b\]\(\S+\): posted <!-- b -->/);
});

test('renamed stories, missing pictures and other people’s issues change nothing', async (t) => {
  const w = await world(t);
  await w.merge(20, { old: {} });
  await rename(join(w.dir, 'old.md'), join(w.dir, 'new-name.md'));
  await w.merge(1, { early: {}, a: {} });
  w.pictures.add('new-name');
  w.pictures.delete('early');
  // Anyone can open an issue that looks like the log.
  w.issues.push({ number: 1, user: { login: 'stranger' }, state: 'open', body: `<!-- instagram-log -->\n- ${day(0)} [x](x): posted <!-- a -->\n` });
  const r = await w.go();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Waits because its picture is not on the site yet: "Story early"/);
  assert.deepEqual(w.titles(), ['Story a']);
});

test('a renamed story is posted if an editor has chosen it, but never again after its old name', async (t) => {
  const w = await world(t);
  await w.merge(20, { old: { instagram: true }, posted: { instagram: true }, shown: { instagram: true }, plain: {} });
  const move = async (ago, names) => {
    for (const [from, to] of Object.entries(names)) { await rename(join(w.dir, `${from}.md`), join(w.dir, `${to}.md`)); w.pictures.add(to); }
    await w.merge(ago, {});
  };
  await move(3, { old: 'old-2', posted: 'posted-2', plain: 'plain-2' });
  await move(2, { 'posted-2': 'posted-3', shown: 'shown-2' });
  await w.merge(1, { fresh: {} });
  // One was posted under its first name according to the log, and one according to the account.
  const filler = Array.from({ length: 200 }, (_, i) => `- ${day(1)} [t](u): posted <!-- filler-${i} -->\n`).join('');
  w.issues.push({ number: 1, user: BOT, state: 'closed', body: `<!-- instagram-log -->\n${filler}- ${day(9)} [t](u): posted <!-- posted -->\n` });
  w.posts.push({ id: '1', caption: 'Story shown\nhttps://a.test/news/shown/' });
  const r = await w.go();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(w.titles(), ['Story shown', 'Story fresh', 'Story old'], 'as an older story, so after the new one');
  assert.match(w.posts[0].caption, /\/news\/old-2\//);
  assert.ok('posted' in readLog(w.issues[0].body), 'the log does not forget the old name');
});

test('an editor can post one story by hand, at once and however old it is', async (t) => {
  const w = await world(t);
  await w.merge(40, { hand: {}, other: {} });
  await w.merge(1, { a: {}, b: {}, c: {} });
  const hand = (story, args) => w.go(args, { INSTAGRAM_STORY: story });
  const dry = await hand('hand', []);
  assert.equal(dry.code, 0, dry.out);
  assert.match(dry.out, /\| Story hand/);
  assert.ok(!/Story [abc]/.test(dry.out));
  assert.equal(w.posts.length, 0);
  const first = await hand('https://if3news.com/news/hand/?from=x#top');
  assert.equal(first.code, 0, first.out);
  assert.ok('hand' in w.logged, 'written down before it is published');
  // It counts as one of the day's three, but does not have to wait for a free place itself.
  await w.go();
  assert.deepEqual(w.titles(), ['Story hand', 'Story a', 'Story b']);
  assert.equal((await hand('other')).code, 0);
  assert.deepEqual(w.titles(), ['Story hand', 'Story a', 'Story b', 'Story other']);
  // The same story, however the address is written.
  await Promise.all(['c', '/news/c/', '/if3news/news/c/', 'if3news.com/news/c/', 'HTTPS://If3news.com/news/c', 'http://localhost:4321/news/c/', 'https://mlveggo.github.io/if3news/news/c/'].map(async (x) => assert.match((await hand(x, [])).out, /\| Story c/, x)));
});

test('a story is posted again only if an editor asks for that, never by mistake or by the queue', async (t) => {
  const w = await world(t);
  w.captions = false; // only the log knows
  await w.merge(1, { hand: {} });
  await w.go();
  const hand = (more) => w.go(['--post'], { INSTAGRAM_STORY: 'hand', ...more }), again = { INSTAGRAM_AGAIN: 'true' };
  const twice = await hand();
  assert.equal(twice.code, 1);
  assert.match(twice.out, new RegExp(`::error::"Story hand" cannot be posted, because it is already in the issue "Instagram log", from ${day(0)}\\. .*"Post it again"`));
  assert.equal(w.posts.length, 1);
  // A repeat that is never confirmed gets its own line, so the older one stays when a person deletes the new one.
  w.lost = 'yes';
  assert.equal((await hand(again)).code, 1);
  const lines = () => w.issues[0].body.split('\n').filter((l) => l.endsWith('<!-- hand -->'));
  assert.deepEqual(lines().map((l) => /check by hand/.test(l)), [true, false]);
  w.issues[0].body = w.issues[0].body.replace(`${lines()[0]}\n`, '');
  w.lost = undefined;
  await w.go();
  assert.equal(w.posts.length, 2, 'the queue leaves it alone');
  assert.equal((await hand(again)).code, 0);
  assert.deepEqual(lines().map((l) => /\[posted\]/.test(l)), [true, true]);
  // Both count towards the three of the day, so there is room for one more.
  await w.merge(1, { a: {}, b: {} });
  await w.go();
  assert.deepEqual(w.titles(), ['Story hand', 'Story hand', 'Story hand', 'Story a']);
});

test('a story chosen by hand that cannot be posted ends the run as failed, and says why', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {}, shown: {}, draft: { draft: true }, off: { instagram: false }, old: { date: day(90) }, bare: {} });
  w.pictures.delete('bare');
  w.posts.push({ id: '1', caption: 'https://a.test/news/shown/' });
  await Promise.all([
    ['nothing-here', /no story with the address \/news\/nothing-here\//],
    ['draft', /it is a draft/],
    ['off', /instagram: false/],
    ['old', /more than 60 days old.*Add "instagram: true"/],
    ['bare', /picture is not on the site/],
    ['shown', /already on the account.*"Post it again"/],
    ['a', /is off/, { INSTAGRAM_FROM: '' }],
    ['a', /starts on/, { INSTAGRAM_FROM: day(-2) }],
    ['a', /INSTAGRAM_TOKEN is not set/, { INSTAGRAM_TOKEN: '' }],
    ['', /only works together with a story/, { INSTAGRAM_AGAIN: 'true' }],
    // Anything that is not a plain address must not fall back to the queue.
    ...['a b', '$(id)', 'a\n::warning::b', '?a', 'https://if3news.com/news/', '../a', '../news/a/', './news/a/', 'other/news/a/', '/other/news/a/', '//news/a/', 'https://if3news.com/news/missing/news/a/', 'https://if3news.com/other/news/a/'].map((x) => [x, /letters, digits and hyphens/]),
  ].map(async ([story, why, more]) => {
    const r = await w.go(['--post'], { INSTAGRAM_STORY: story, ...more });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, new RegExp(`^::error::.*${why.source}`, 'm'));
    assert.ok(!/^::warning/m.test(r.out));
  }));
  assert.deepEqual([w.posts.length, w.containers.length], [1, 0]);
});

test('renames that share a name in one commit, and a story that comes back, are not posted again', async (t) => {
  const w = await world(t);
  w.captions = false; // only the log knows
  const long = (x) => ({ summary: Array.from({ length: 60 }, (_, i) => `${x}${i}`).join(' ') });
  await w.merge(20, { a: long('one'), b: { instagram: true, ...long('two') }, x: { instagram: true, ...long('three') }, q: { instagram: true, ...long('four') } });
  w.pictures.delete('q');
  await w.go();
  assert.deepEqual(w.titles().sort(), ['Story b', 'Story x']);
  // b becomes c and a becomes b in the same commit.
  await rename(join(w.dir, 'b.md'), join(w.dir, 'c.md'));
  await rename(join(w.dir, 'a.md'), join(w.dir, 'b.md'));
  await rename(join(w.dir, 'x.md'), join(w.dir, 'y.md'));
  // q was never posted. It moves, and another story takes over its name.
  await rename(join(w.dir, 'q.md'), join(w.dir, 'q-2.md'));
  await w.merge(3, { q: { title: 'Another story', ...long('five') } });
  // y is removed by mistake and put back.
  const y = await readFile(join(w.dir, 'y.md'));
  await rm(join(w.dir, 'y.md'));
  await w.merge(2, {});
  await writeFile(join(w.dir, 'y.md'), y);
  await w.merge(1, {});
  for (const slug of ['c', 'y', 'q-2']) w.pictures.add(slug);
  const r = await w.go();
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(w.titles().slice(2), ['Story q'], 'only the one that was never posted');
});

test('before the start date nothing is posted, and a dry run shows what comes then', async (t) => {
  const w = await world(t);
  await w.merge(20, { chosen: { instagram: true } });
  await w.merge(1, { early: {} });
  const start = day(-2), soon = { INSTAGRAM_FROM: start };
  const r = await w.go(['--post'], soon);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`Nothing is posted yet: posting to Instagram starts on ${start}`));
  assert.match(r.out, /The key works/, 'a problem with the key shows up before the first day');
  assert.ok(w.calls.every((c) => c.startsWith('GET')));
  assert.deepEqual([w.posts.length, w.containers.length, w.issues.length], [0, 0, 0]);
  // What was posted today does not count against the first day.
  w.issues.push({ number: 1, user: BOT, state: 'closed', body: `<!-- instagram-log -->\n${['p', 'q', 'r'].map((slug) => `- ${day(0)} [t](u): posted <!-- ${slug} -->\n`).join('')}` });
  const dry = (await w.go([], soon)).out;
  assert.match(dry, new RegExp(`Posting starts on ${start}, so this shows what would be posted then`));
  assert.match(dry, /\| Story chosen/);
  assert.ok(!dry.includes('Story early'), 'merged before the first day');
  w.issues.length = 0;
  await w.go(['--post'], { INSTAGRAM_FROM: day(0) });
  assert.deepEqual(w.titles(), ['Story chosen']);
});

test('a story that Instagram refuses does not hold back the others', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {} });
  // Refused at once, refused after a look at the picture, and never ready.
  w.refused = { a: { code: 36004, error_subcode: 2207010, message: 'The caption was too long' }, b: 'ERROR', c: 'IN_PROGRESS' };
  const r = await w.go();
  assert.equal(r.code, 1, 'a failed run sends the editor an email');
  assert.match(r.out, /::error::"Story a" was not posted\. Instagram said no: The caption was too long \(code 36004\/2207010\)/);
  assert.match(r.out, /::error::"Story b" was not posted\. .*\(ERROR\)/);
  assert.match(r.out, /::error::"Story c" was not posted\. .*five minutes/);
  assert.deepEqual(w.titles(), ['Story d', 'Story e', 'Story f'], 'a refused story does not use up a place');
  assert.deepEqual(Object.keys(readLog(w.issues[0].body)).sort(), ['d', 'e', 'f'], 'a refused story stays untried');
  // Two pictures that never get ready mean that Instagram is slow, and the workflow has a time limit.
  w.refused = { a: 'IN_PROGRESS', b: 'IN_PROGRESS' };
  w.issues[0].body = w.issues[0].body.replaceAll(`- ${day(0)}`, `- ${day(1)}`);
  assert.equal((await w.go()).code, 1);
  assert.equal(w.posts.length, 3);
  // Once the stories are mended they are posted.
  w.refused = undefined;
  assert.equal((await w.go()).code, 0);
  assert.deepEqual(w.titles().slice(3), ['Story a', 'Story b', 'Story c']);
});

test('what the run can do without does not count as a story that Instagram could not take', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {}, b: {}, c: {}, d: {} });
  // Captions and the addresses of posts fail all the time, and one story fails once.
  Object.assign(w, { shy: true, refused: { a: { code: -1, is_transient: true, message: 'Try again later' } } });
  const r = await w.go();
  assert.equal(r.code, 1);
  assert.match(r.out, /::error::"Story a" was not posted\. .*The next run tries it again/);
  assert.deepEqual(w.titles(), ['Story b', 'Story c', 'Story d']);
});

test('a problem that hits every story stops the run at the first one', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {}, b: {}, c: {}, d: {} });
  const tries = () => w.calls.filter((c) => c === 'POST /ig/178/media').length;
  w.refuse = /178\/media$/; // a rate limit
  assert.equal((await w.go()).code, 1);
  assert.equal(tries(), 1);
  assert.deepEqual(readLog(w.issues[0].body), {});
  // An answer that Instagram is down can be about one picture, so the next story shows which it is.
  Object.assign(w, { refuse: undefined, down: true });
  assert.equal((await w.go()).code, 1);
  assert.equal(tries(), 3);
  assert.deepEqual(readLog(w.issues[0].body), {});
  // A post that may or may not have gone out stops the run at once, whatever the reason.
  Object.assign(w, { down: false, lost: 'yes' });
  assert.equal((await w.go()).code, 1);
  assert.equal(tries(), 4);
  assert.deepEqual(Object.keys(readLog(w.issues[0].body)), ['a']);
});
test('refusals: one picture or caption, or a problem with the key, the account or Instagram', async (t) => {
  let answer;
  t.mock.method(globalThis, 'fetch', async () => new Response(answer, { status: 400 }));
  const thrown = (body, ig = instagram(KEY)) => { answer = typeof body === 'string' ? body : JSON.stringify(body); return ig.prepare('178', {}).catch((e) => e); };
  for (const code of [-2, -1, 100, 9004, 36000, 36001, 36003, 36004]) assert.ok(await thrown({ error: { code } }) instanceof Refused, String(code));
  for (const code of [190, 102, 10, 200, 299, 4, 17, 32, 613, 80002, 9, 25, 368, undefined]) assert.ok(!(await thrown({ error: { code } }) instanceof Refused), String(code));
  // Once it can be the picture, twice it is Instagram.
  for (const error of [{ code: 1 }, { code: 2 }, { code: -1 }, { code: 100, is_transient: true }]) {
    const ig = instagram(KEY);
    assert.deepEqual([await thrown({ error }, ig) instanceof Refused, await thrown({ error }, ig) instanceof Refused], [true, false], JSON.stringify(error));
  }
  for (const body of ['<html>', {}]) assert.ok(!(await thrown(body) instanceof Refused), JSON.stringify(body));
});

test('a dry run and a switched-off workflow post nothing and change nothing', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {} });
  const dry = await w.go([]);
  assert.match(dry.out, /The key works, for the account test_account/);
  assert.match(dry.out, /Picture: http.*\/instagram\/a\.jpg/);
  assert.match(dry.out, /\| Story a/);
  // Without a start date it shows what turning it on today would do, so only the older stories that are chosen.
  await w.merge(3, { chosen: { instagram: true } });
  const off = (await w.go([], { INSTAGRAM_FROM: '', INSTAGRAM_TOKEN: '', GITHUB_TOKEN: '' })).out;
  assert.match(off, /\| Story chosen/);
  assert.ok(!off.includes('Story a'));
  assert.match((await w.go(['--post'], { INSTAGRAM_FROM: '' })).out, /is off/);
  assert.match((await w.go(['--post'], { INSTAGRAM_TOKEN: '' })).out, /INSTAGRAM_TOKEN is not set/);
  assert.equal((await w.go(['--post'], { GITHUB_ACTIONS: '' })).code, 1);
  assert.equal((await w.go(['--post'], { INSTAGRAM_FROM: 'today' })).code, 1);
  assert.ok(w.calls.every((c) => c.startsWith('GET')));
  assert.deepEqual([w.posts.length, w.containers.length, w.issues.length], [0, 0, 0]);
});

test('the key stays secret when something goes wrong', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {} });
  w.refuse = /178\/media$/;
  const refused = await w.go();
  assert.match(refused.out, /::error::Instagram said no: Restricted \*\*\* and \*\*\* \(code 4\/2207051\)/);
  assert.match((await w.go(['--post'], { INSTAGRAM_TOKEN: `${KEY}Z` })).out, /key has expired or been withdrawn/);
  assert.match((await w.go(['--post'], { INSTAGRAM_TOKEN: `${KEY}\n${KEY}` })).out, /space or line break/);
  assert.match((await w.go(['--post'], { INSTAGRAM_API_URL: 'http://127.0.0.1:1' })).out, /no usable answer/);
  Object.assign(w, { refuse: undefined, status: 'ERROR' });
  assert.match((await w.go()).out, /could not use the picture \(ERROR\)/);
  assert.equal(w.posts.length, 0);
  assert.deepEqual(readLog(w.issues[0].body), {}, 'nothing was published, so the story can be tried again');
});

test('each kind of key goes to its own address at Meta', () => {
  assert.equal(address(KEY), 'https://graph.facebook.com/v27.0');
  assert.equal(address(OLDER_KEY), 'https://graph.instagram.com/v27.0');
});

test('a key that reaches no account, or several, posts nothing', async (t) => {
  const w = await world(t);
  await w.merge(1, { a: {} });
  for (const accounts of [[], [...w.accounts, { id: '179', username: 'private_account' }]]) {
    w.accounts = accounts;
    const r = await w.go();
    assert.equal(r.code, 1);
    assert.match(r.out, new RegExp(`exactly one account, but it reaches ${accounts.length}`));
    assert.ok(!r.out.includes('private_account'));
  }
  assert.equal(w.containers.length, 0);
});

test('a key that lasts 60 days gets one reminder in good time, counted again once it is closed', async (t) => {
  const w = await world(t);
  w.key = OLDER_KEY;
  await w.merge(1, { a: {} });
  const reminders = () => w.issues.filter((i) => i.title === 'Renew the Instagram key');
  // Nobody has said how old the key is, so the first one comes at once.
  await w.go();
  await w.go();
  assert.equal(reminders().length, 1);
  assert.match(reminders()[0].body, /cannot see how old/);
  Object.assign(reminders()[0], { state: 'closed', closed_at: `${day(1)}T00:00:00Z` });
  await w.go();
  assert.equal(reminders().length, 1);
  reminders()[0].closed_at = `${day(46)}T00:00:00Z`;
  await w.go();
  assert.equal(reminders().length, 2);
  assert.match(reminders()[1].body, /about 46 days old/);
  // The newer keys do not run out, so there is nothing to remind about.
  w.key = KEY;
  w.issues.length = 1;
  await w.go();
  assert.equal(reminders().length, 0);
});

test('the workflow cannot be started by a pull request, and the key reaches only the script', async () => {
  const text = await readFile(new URL('../.github/workflows/instagram.yml', import.meta.url), 'utf8');
  const { on, jobs, concurrency } = parse(text);
  assert.deepEqual(Object.keys(on).sort(), ['schedule', 'workflow_dispatch', 'workflow_run']);
  assert.equal(on.workflow_run.workflows[0], parse(await readFile(new URL('../.github/workflows/site.yml', import.meta.url), 'utf8')).name);
  // Only a build of a merge, or one that someone with write access or the workflow itself started. Never one of a pull request.
  const [, builds, ending] = jobs.post.if.match(/contains\(fromJSON\('(.*?)'\), github\.event\.workflow_run\.event\) && github\.event\.workflow_run\.conclusion == '(\w+)'/);
  assert.deepEqual([JSON.parse(builds), ending], [['push', 'workflow_dispatch'], 'success']);
  assert.match(jobs.post.if, /^github\.ref == 'refs\/heads\/main' && \(/);
  assert.equal(concurrency.queue, 'max', 'a run with nothing to do never throws out one that posts');
  assert.equal(text.split('secrets.').length, 2);
  const last = jobs.post.steps.at(-1);
  assert.ok(last.env.INSTAGRAM_TOKEN);
  // Free text goes through the environment, never into a command.
  assert.equal(last.env.INSTAGRAM_STORY, '${{ inputs.story }}');
  assert.equal(last.env.INSTAGRAM_AGAIN, '${{ inputs.again }}');
  assert.ok(jobs.post.steps.every((s) => !/inputs\.(story|again)/.test(s.run ?? '')));
  assert.deepEqual([on.workflow_dispatch.inputs.post.default, on.workflow_dispatch.inputs.again.default], [false, false]);
  assert.ok(!jobs.post.steps.some((s) => s.with?.ref), 'the code always comes from main');
});
