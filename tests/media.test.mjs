import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { duration, parseMedia, platform, youtubeId } from '../src/lib/media.ts';

const read = async (p) => JSON.parse(await readFile(new URL(`../${p}`, import.meta.url), 'utf8'));
const base = {
  checkedOn: '2026-01-02',
  people: { a: { name: 'Robin Example', role: 'chair', proof: 'https://example.org/board' } },
  items: [
    { kind: 'video', format: 'interview', title: 'Older', by: 'Channel', source: 'if3', language: 'en', date: '2025-01-01', seconds: 60, url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', why: 'Worth it.', people: ['a'] },
    { kind: 'podcast', format: 'interview', title: 'Newer', by: 'Show', source: 'independent', language: 'sv', date: '2025-06-01', seconds: 60, url: 'https://open.spotify.com/episode/0000000000000000000000', why: 'Worth it.', people: [] },
  ],
  shows: [{ name: 'Show', url: 'https://open.spotify.com/show/0000000000000000000000', language: 'sv', episodes: 10, relevant: 4, latest: '2025-06-01', why: 'Worth it.' }],
  channels: [{ name: 'Channel', url: 'https://www.youtube.com/@channel', who: 'IF3' }],
};
/** A copy of the valid data with one change. */
const having = (change) => { const m = structuredClone(base); change(m); return m; };

test('media: the real and the demo data are valid and newest first', async () => {
  for (const p of ['data/media.json', 'demo/media.json']) {
    const { items } = parseMedia(await read(p));
    assert.ok(items.length);
    assert.deepEqual(items.map((i) => i.date), items.map((i) => i.date).sort().reverse(), p);
  }
});
test('media: the demo shows nobody from the real data', async () => {
  const [real, demo] = [await read('data/media.json'), await read('demo/media.json')];
  const names = (m) => [...Object.values(m.people).map((p) => p.name), ...[...m.items, ...m.shows, ...m.channels].map((x) => x.url)];
  assert.deepEqual(names(demo).filter((n) => names(real).includes(n)), []);
});
test('media: sorts by date, whatever the order in the file', () => assert.deepEqual(parseMedia(base).items.map((i) => i.title), ['Newer', 'Older']));
test('media: bad entries stop the build', () => {
  const bad = {
    'other site': (m) => { m.items[0].url = 'https://example.org/watch?v=aaaaaaaaaaa'; },
    'script link': (m) => { m.items[1].url = 'javascript:alert(1)'; },
    'extra link parts': (m) => { m.items[0].url += '&list=x'; },
    'podcast filed as video': (m) => { m.items[1].kind = 'video'; },
    'date that does not exist': (m) => { m.items[0].date = '2025-02-30'; },
    'date in the future': (m) => { m.items[0].date = '2999-01-01'; },
    'unknown language': (m) => { m.items[0].language = 'xx'; },
    'unknown source': (m) => { m.items[0].source = 'fan'; },
    'no length': (m) => { delete m.items[0].seconds; },
    'misspelt field': (m) => { m.items[0].langauge = 'en'; },
    'description pasted in': (m) => { m.items[0].why = 'x'.repeat(141); },
    'person without an entry': (m) => { m.items[0].people.push('b'); },
    'person nobody uses': (m) => { m.items[0].people = []; },
    'role without proof': (m) => { delete m.people.a.proof; },
    'listed twice': (m) => { m.items.push({ ...m.items[0], title: 'Again' }); },
    'more relevant than exist': (m) => { m.shows[0].relevant = 11; },
  };
  for (const [name, change] of Object.entries(bad)) assert.throws(() => parseMedia(having(change)), /media\.json/, name);
});
test('media: lengths and platforms', () => {
  assert.deepEqual([90, 599, 2286, 3600, 33753, 7199].map(duration), ['1:30 min', '9:59 min', '38 min', '1 h', '9 h 23 min', '2 h']);
  assert.equal(youtubeId('https://www.youtube.com/watch?v=0Sg0YrspFo4'), '0Sg0YrspFo4');
  assert.equal(youtubeId('https://open.spotify.com/episode/0000000000000000000000'), undefined);
  assert.equal(platform('https://podcasts.apple.com/se/podcast/x/id1?i=2'), 'Apple Podcasts');
});
