import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { parse } from 'yaml';
import { unreadable } from '../scripts/lib/unreadable.mjs';

const run = promisify(execFile), hour = 36e5, start = Date.parse('2027-01-10T06:50:00Z');
const folder = () => mkdtemp(join(tmpdir(), 'unr-'));
const one = { id: 'one', name: 'One' }, refused = new Error('HTTP 415');

test('unreadable: a site counts as a failure only after about a day, and is forgotten once it answers', async (t) => {
  const said = t.mock.method(console, 'log', () => {}), last = () => said.mock.calls.at(-1).arguments[0];
  const file = join(await folder(), 'm.json');
  await writeFile(file, '{}');
  const visit = async (hours, ...missed) => {
    const sites = await unreadable(file, start + hours * hour);
    for (const s of missed) sites.missed(s, refused);
    return sites.done(2);
  };
  assert.equal(await visit(0, one), false);
  assert.match(last(), /^::warning::One: could not be read, the next run tries again: HTTP 415$/);
  for (const hours of [6, 12, 18]) assert.equal(await visit(hours, one), false);
  assert.equal(await visit(24, one), true);
  assert.equal(last(), '::error::One: HTTP 415 (not readable since 2027-01-10 06:50 UTC)');
  assert.equal(await visit(30), false);
  assert.equal(await visit(36, one), false, 'it answered in between, so the clock starts again');
});

test('unreadable: the daily check fails on the second morning, even if it starts a little early', async (t) => {
  t.mock.method(console, 'log', () => {});
  const file = join(await folder(), 'm.json');
  await writeFile(file, '{}');
  for (const [hours, failed] of [[0, false], [23.5, true]]) {
    const sites = await unreadable(file, start + hours * hour);
    sites.missed(one, refused);
    assert.equal(await sites.done(2), failed);
  }
});

test('unreadable: without a memory every failure counts at once', async (t) => {
  t.mock.method(console, 'log', () => {});
  const dir = await folder(), broken = join(dir, 'broken.json'), future = join(dir, 'future.json');
  await writeFile(broken, '{"one": ');
  for (const file of [undefined, join(dir, 'none.json'), broken]) {
    const sites = await unreadable(file, start);
    sites.missed(one, refused);
    assert.equal(await sites.done(2), true, String(file));
  }
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'none.json'), 'utf8')), { one: '2027-01-10T06:50:00.000Z' }, 'the next run has a memory');
  // A date that cannot be right starts the clock now, instead of never or at once.
  await writeFile(future, JSON.stringify({ one: '2099-01-01T00:00:00Z' }));
  const sites = await unreadable(future, start);
  sites.missed(one, refused);
  assert.equal(await sites.done(2), false);
  assert.equal(JSON.parse(await readFile(future, 'utf8')).one, '2027-01-10T06:50:00.000Z');
});

test('unreadable: if no site at all can be read, the run fails at once', async (t) => {
  t.mock.method(console, 'log', () => {});
  const file = join(await folder(), 'm.json');
  await writeFile(file, '{}');
  const sites = await unreadable(file, start);
  for (const s of [one, { id: 'two', name: 'Two' }]) sites.missed(s, refused);
  assert.equal(await sites.done(2), true);
  assert.equal(await (await unreadable(file, start)).done(0), false, 'nothing to read is no failure');
});

test('both collecting jobs: a short block is a warning, a long one or trouble at GitHub is a failure', async () => {
  const blocked = new Set(), issues = [];
  let github = 201;
  const feed = `<?xml version="1.0"?><rss version="2.0"><channel><title>F</title><item><title>National team named</title><link>/news/a</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  const server = createServer(async (req, res) => {
    if (req.url === '/robots.txt') return res.end('');
    if (req.url.startsWith('/repos/')) {
      if (req.method === 'GET') return res.end('[]');
      let b = ''; for await (const c of req) b += c;
      if (github < 300) issues.push(JSON.parse(b));
      res.statusCode = github; return res.end('{}');
    }
    if (blocked.has(req.url)) { res.statusCode = 415; return res.end('<h1>Are you human?</h1>'); }
    res.end(req.url.startsWith('/feed') ? feed : '<h2>2027</h2><p>Guld - Ann, A</p>');
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const at = `http://127.0.0.1:${server.address().port}`, dir = await folder(), memory = join(dir, 'memory.json');
  const list = (path, more) => JSON.stringify(['a', 'b'].map((id) => ({ id, name: `Site ${id}`, enabled: true, url: `${at}/${path}-${id}`, ...more })));
  const file = (name) => join(dir, name);
  const lists = { collect: ['sources.json', list('feed', { type: 'rss', origin: 'National federation', category: 'National Federations', region: 'Europe', country: 'Testland' })], 'check-results': ['pages.json', list('page', { lines: '^guld\\b' })] };
  for (const [name, text] of Object.values(lists)) await writeFile(file(name), text);
  await writeFile(file('seen.json'), '{}');
  const env = { ...process.env, NO_PROXY: '*', no_proxy: '*', UNREADABLE_FILE: memory, SOURCES_FILE: file('sources.json'), RESULTS_PAGES_FILE: file('pages.json'), RESULTS_SEEN_FILE: file('seen.json'), FETCH_GAP: '0', GITHUB_API_URL: at, GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 't' };
  try {
    for (const [script, path] of [['collect', '/feed-a'], ['check-results', '/page-a']]) {
      const go = async (remembered) => {
        await writeFile(memory, JSON.stringify(remembered));
        const r = await run('node', [`scripts/${script}.mjs`, '--open'], { env }).catch((e) => e);
        return { code: r.code ?? 0, out: r.stdout, memory: JSON.parse(await readFile(memory, 'utf8')) };
      };
      issues.length = 0; github = 201; blocked.add(path);
      const short = await go({});
      assert.equal(short.code, 0, short.out);
      assert.match(short.out, /::warning::Site a: could not be read, the next run tries again: HTTP 415/);
      assert.match(short.out, /Site b: 1 found, 1 new/);
      assert.equal(issues.length, 1, 'the other site is still collected');
      assert.deepEqual(Object.keys(short.memory), ['a']);
      const long = await go({ a: new Date(Date.now() - 25 * hour).toISOString() });
      assert.equal(long.code, 1);
      assert.match(long.out, /::error::Site a: HTTP 415 \(not readable since /);
      blocked.clear();
      const well = await go(short.memory);
      assert.equal(well.code, 0);
      assert.deepEqual(well.memory, {});
      github = 500;
      const trouble = await go({});
      assert.equal(trouble.code, 1, 'an issue that cannot be opened is never waited out');
      assert.match(trouble.out, /::error::Site a: GitHub API/);
      assert.deepEqual(trouble.memory, {});
      // A mistake in our own list is never waited out either, and the site is not asked.
      github = 201;
      const [name, text] = lists[script], [a, b] = JSON.parse(text);
      for (const [change, why] of [[{ url: 'example' }, /url is not a web address/], [{ url: undefined }, /url is not a web address/], ...(script === 'collect'
        ? [[{ type: 'page' }, /need a linkPattern/], [{ type: 'page', linkPattern: '(' }, /Invalid regular expression/], [{ type: 'atom' }, /type must be/], [{ region: 'Mars' }, /not a known value/]]
        : [[{ lines: undefined }, /exactly one of/], [{ links: '/x' }, /exactly one of/], [{ lines: '(' }, /Invalid regular expression/], [{ lines: undefined, links: '[' }, /Invalid regular expression/], [{ lines: undefined, feed: '*' }, /Invalid regular expression/]])]) {
        await writeFile(file(name), JSON.stringify([{ ...a, ...change }, b]));
        const r = await go({});
        assert.equal(r.code, 1, r.out);
        assert.match(r.out, new RegExp(`^::error::Site a: .*${why.source}`, 'm'));
        assert.match(r.out, /Site b: 1 found/);
        assert.deepEqual(r.memory, {});
      }
    }
  } finally { server.close(); }
});

test('the workflows keep the memory from one run to the next', async () => {
  const keys = [];
  for (const [file, script] of [['collect', 'collect'], ['results', 'check-results']]) {
    const { steps } = Object.values(parse(await readFile(`.github/workflows/${file}.yml`, 'utf8')).jobs)[0];
    const at = (what) => steps.findIndex((s) => (s.uses ?? s.run).startsWith(what));
    const [read, job, save] = [at('actions/cache/restore@'), at(`node scripts/${script}.mjs`), at('actions/cache/save@')];
    assert.ok(read >= 0 && read < job && job < save, file);
    assert.equal(steps[job].env.UNREADABLE_FILE, steps[read].with.path);
    assert.equal(steps[save].with.path, steps[read].with.path);
    assert.equal(steps[save].with.key, steps[read].with.key);
    assert.ok(steps[read].with.key.startsWith(steps[read].with['restore-keys']));
    assert.match(steps[save].with.key, /github\.run_id.*github\.run_attempt/, 'a saved memory cannot be changed, so every run needs a new name');
    assert.equal(steps[save].if, '${{ !cancelled() }}', 'also saved when the run failed');
    keys.push(steps[read].with['restore-keys']);
  }
  assert.notEqual(keys[0], keys[1]);
});
