import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { filterCss, kinds, length, parseMedia } from '../src/lib/media.ts';

const item = { title: 'A talk', by: 'A show', language: 'en', maker: 'independent', region: 'global', date: '2026-01-02', seconds: 600, youtube: 'abcdefghijk', why: 'Worth it.', checkedOn: '2026-01-03' };
const show = { name: 'A show', url: `https://open.spotify.com/show/${'a'.repeat(22)}`, language: 'sv', about: 'About.', relevant: 2, total: 5, countedOn: '2026-01-03' };
const channel = { name: 'A channel', url: 'https://www.youtube.com/@a', maker: 'if3', about: 'About.', basis: 'Linked.', checkedOn: '2026-01-03' };
const person = { name: 'A talk', role: 'chair', proof: 'https://example.org/board', checkedOn: '2026-01-03' };
const now = new Date('2026-01-03T12:00:00Z');
const parse = (change = {}, rest = {}) => parseMedia({ items: [{ ...item, ...change }], people: [person], shows: [show], channels: [channel], ...rest }, now);

for (const name of ['data', 'demo']) test(`${name}/media.json is valid and newest first`, async () => {
  const { items } = parseMedia(JSON.parse(await readFile(new URL(`../${name}/media.json`, import.meta.url), 'utf8')));
  assert.ok(items.length);
  assert.deepEqual(items.map((m) => m.date), items.map((m) => m.date).sort().reverse());
});
test('media: a good entry passes', () => assert.equal(parse().items[0].title, 'A talk'));
test('media: bad entries stop the build and name the entry', () => {
  const bad = [
    { youtube: undefined }, // nothing to play
    { youtube: 'https://youtu.be/abcdefghijk' },
    { spotify: 'short' },
    { apple: 'https://podcasts.apple.com/us/podcast/a-show/id1' }, // a show, not an episode
    { apple: 'https://podcasts.apple.com.evil.test/us/podcast/a/id1?i=2' },
    { language: 'xx' },
    { maker: 'official' },
    { date: '2026-01-04' }, // published after it was checked
    { date: '2026-02-30' },
    { checkedOn: '2026-02-01' }, // checked in the future
    { seconds: 0 },
    { why: '<b>Bold</b>' },
    { why: '' },
    { image: '/cover.jpg' }, // no cover art, and no unknown fields
  ];
  for (const change of bad) assert.throws(() => parse(change), /data\/media\.json is not valid/, JSON.stringify(change));
  assert.throws(() => parse({ seconds: 0 }), /items "A talk", seconds/);
});
test('media: shows and channels link to Spotify or YouTube only, and counts add up', () => {
  for (const url of ['http://www.youtube.com/@a', 'https://example.org/@a', 'https://open.spotify.com.evil.test/show/x', 'javascript:alert(1)']) assert.throws(() => parse({}, { channels: [{ ...channel, url }] }), JSON.stringify(url));
  assert.throws(() => parse({}, { shows: [{ ...show, relevant: 6 }] }), /more relevant episodes/);
});
test('media: a role needs a proof page and a person who is on the page', () => {
  assert.throws(() => parse({}, { people: [{ ...person, proof: undefined }] }), /people "A talk", proof/);
  assert.throws(() => parse({}, { people: [{ ...person, proof: 'http://example.org/' }] }), /not valid/);
  assert.throws(() => parse({}, { people: [{ ...person, name: 'Someone Else' }] }), /"Someone Else" is not in any item/);
});
test('media: the demo shows nothing from the real data', async () => {
  const [real, demo] = await Promise.all(['data', 'demo'].map(async (d) => JSON.parse(await readFile(new URL(`../${d}/media.json`, import.meta.url), 'utf8'))));
  const ids = (m) => [...m.items.flatMap((i) => [i.youtube, i.spotify, i.apple]), ...m.people.map((p) => p.name), ...[...m.shows, ...m.channels].map((s) => s.url)].filter(Boolean);
  assert.deepEqual(ids(demo).filter((x) => ids(real).includes(x)), []);
});
test('media: nothing is listed twice', () => {
  assert.throws(() => parse({}, { items: [item, { ...item, title: 'Same video again' }] }), /listed twice/);
  assert.throws(() => parse({}, { shows: [show, show] }), /listed twice/);
});
test('media: a file with the wrong shape is refused', () => { for (const raw of [undefined, null, [], {}, { items: [] }]) assert.throws(() => parseMedia(raw, now), /not valid/); });
test('media: kinds and lengths', () => {
  assert.deepEqual(kinds({ youtube: 'a', spotify: 'b' }), ['video', 'podcast']);
  assert.deepEqual(kinds({ apple: 'c' }), ['podcast']);
  assert.deepEqual([20, 61, 3590, 3600, 4980, 42800].map(length), ['1 min', '1 min', '1 h', '1 h', '1 h 23 min', '11 h 53 min']);
});
test('media: the filter shows "nothing here" only for empty combinations', () => {
  const css = filterCss([item, { ...item, language: 'sv', youtube: undefined, spotify: 'a'.repeat(22) }]);
  const shown = css.split('\n').find((l) => l.includes('display:block'));
  assert.ok(shown.includes('#type-video:checked):has(#lang-sv:checked)') && shown.includes('#type-podcast:checked):has(#lang-en:checked)'));
  assert.ok(!shown.includes('#type-video:checked):has(#lang-en:checked)'));
  assert.ok(!shown.includes('#lang-all'));
  // Only videos: "Podcasts" is empty in every language, also with "All" picked.
  assert.match(filterCss([{ ...item, spotify: undefined, youtube: 'aaaaaaaaaaa' }]), /#type-podcast:checked\):has\(#lang-all:checked\) \.none/);
});
