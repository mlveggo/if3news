import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { APART, boardMatches, KEYS, matches, notes, options, query, rankings, rankRows, readWant, toRow } from '../src/lib/results.ts';

const read = async (f) => JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const results = await read('results'), boards = await read('leaderboards'), rows = results.map(toRow);

const make = (o, ...podium) => toRow({ year: 2025, competition: 'Worlds', level: 'world', division: 'Individual', ageCategory: 'Senior', gender: 'Women', ...o, podium: podium.map((p, i) => ({ place: i + 1, name: p[0], country: p[1] })) });
const small = [
  make({}, ['Ann', 'Norway'], ['Bo', 'Sweden'], ['Cy', 'Norway']),
  make({ gender: 'Men', year: 2024 }, ['Dan', 'Sweden'], ['Ed', 'Norway'], ['Bo', 'Finland']),
  make({ division: 'Team', gender: 'Mixed' }, ['Team Norway', 'Norway'], ['Team Sweden', 'Sweden']),
  make({ level: 'national', competition: 'Swedish Championships', ageCategory: 'Masters 30-34' }, ['Eva', 'Sweden'], ['Bo', 'Sweden']),
];
const names = (list) => list.map((r) => [r.name, r.country, ...r.medals].filter((x) => x !== undefined).join(' '));

test('results: division and gender become one choice', () => assert.deepEqual(small.map((r) => r.event), ['Women', 'Men', 'Mixed team', 'Women']));
test('results: country filter looks at the medallists, not the host', () => {
  assert.equal(matches(small[1], { country: 'Finland' }), true);
  assert.equal(matches(small[0], { country: 'Finland' }), false);
  assert.equal(matches(small[1], { country: 'Finland', athlete: 'Dan' }), false, 'athlete and country must be the same person');
});
test('results: "Masters" covers every Masters age group, and nothing else', () => {
  const list = [small[0], small[3], make({ ageCategory: 'Masters 40-44' }, ['Flo', 'Norway'])];
  assert.deepEqual(options(list, {}, 'age'), [['Senior', 1], ['Masters', 2], ['Masters 30-34', 1], ['Masters 40-44', 1]]);
  assert.deepEqual(list.map((r) => matches(r, { age: 'Masters' })), [false, true, true]);
  assert.deepEqual(readWant('?age=Masters', list), { age: 'Masters' });
});
test('rankings: names with two IF3 profiles are never added together', () => {
  const { athletes } = rankings(rows, {});
  for (const who of APART) {
    const found = athletes.filter((a) => `${a.name}, ${a.country}` === who);
    assert.ok(found.length > 1 && found.every((a) => a.year && a.medals[0] + a.medals[1] + a.medals[2] === 1), who);
  }
  assert.ok(athletes.every((a) => !a.year || APART.includes(`${a.name}, ${a.country}`)));
});
test('rankings: national championships never count for a country', () => {
  const r = rankings(small, {});
  assert.deepEqual([r.podiums, r.level, r.counted], [4, 'world', 3]);
  assert.equal(notes(r).countries, 'Counts 3 World Championship results. Continental and national championships are left out.');
  assert.deepEqual(names(r.countries), ['Norway 2 1 1', 'Sweden 1 2 0', 'Finland 0 0 1']);
  assert.deepEqual(rankings(small, { competition: 'Swedish Championships' }).countries, []);
});
test('rankings: same name in two countries stays two athletes, team medals name no athlete', () => {
  assert.deepEqual(names(rankings(small, {}).athletes), ['Ann Norway 1 0 0', 'Dan Sweden 1 0 0', 'Bo Sweden 0 1 0', 'Ed Norway 0 1 0', 'Bo Finland 0 0 1', 'Cy Norway 0 0 1']);
});
test('rankings: continental championships count only when no World Championship matches', () => {
  const more = [...small, make({ level: 'european', competition: 'Europeans' }, ['Ann', 'Norway'])];
  assert.deepEqual(rankings(more, {}).countries, rankings(small, {}).countries);
  assert.deepEqual(names(rankings(more, { competition: 'Europeans' }).countries), ['Norway 1 0 0']);
});
test('rankings: an empty athlete table says what was left out', () => {
  const list = [small[2], small[3]];
  assert.equal(notes(rankings(list, {})).athletes, 'The World Championship results that match are for teams, and the sources name the team, not the athletes. Continental and national championships are left out.');
  assert.equal(notes(rankings([small[2]], {})).athletes, 'The World Championship results that match are for teams, and the sources name the team, not the athletes.');
});
test('rankings: national titles count for athletes when nothing else matches', () => {
  const r = rankings(small, { age: 'Masters 30-34' });
  assert.equal(r.level, 'national');
  assert.deepEqual(names(r.athletes), ['Eva Sweden 1 0 0', 'Bo Sweden 0 1 0']);
});
test('rankings follow the filters, and equal medals share a rank', () => {
  assert.deepEqual(names(rankings(small, { country: 'Sweden' }).athletes), ['Dan Sweden 1 0 0', 'Bo Sweden 0 1 0']);
  assert.deepEqual(rankings(small, {}).athletes.map((a) => a.rank), [1, 1, 3, 3, 5, 5]);
});
test('ranking rows: names are escaped and link on top of the filters', () => {
  const html = rankRows([{ rank: 1, name: '<b>"x"</b>', country: 'A&B', medals: [1, 0, 2] }], { year: '2025' });
  assert.ok(!/<b>/.test(html));
  assert.match(html, /href="\?year=2025&amp;country=A%26B&amp;athlete=/);
  assert.match(html, /<td>3<\/td><\/tr>$/);
});
test('filters: address round trip, unknown values are dropped', () => {
  const want = { year: '2025', event: 'Mixed team', country: 'Norway' };
  assert.deepEqual(readWant(query(want), small), want);
  assert.deepEqual(readWant('?year=1999&country=Norway&x=1&event=', small), { country: 'Norway' });
  assert.equal(query({}), '');
});

// The published data
const wants = [{}, { year: '2026' }, { country: 'Sweden' }, { country: 'Norway', event: 'Women' }, { age: 'Masters' }, { age: 'Junior', year: '2025' }, { event: 'Men', age: 'Masters 50-54' }, { competition: 'IF3 World Championships', event: 'Women' }];
test('filters: every choice offered gives a result or a link, and the number is right', () => {
  for (const want of wants) for (const key of KEYS.filter((k) => k !== 'athlete')) for (const [value, n] of options(rows, want, key, boards)) {
    const next = { ...want, [key]: value };
    assert.equal(rows.filter((r) => matches(r, next)).length, n, JSON.stringify(next));
    assert.ok(n || boards.some((b) => boardMatches(b, next)), `dead end: ${JSON.stringify(next)}`);
  }
});
test('filters: a linked page for women, men or teams only follows the athletes filter', () => {
  const board = (only) => ({ year: 2025, competition: 'Cup', level: 'national', country: 'Iran', groups: ['Senior'], only, on: 'x', url: 'https://x.org/' });
  const fits = (only) => ['Women', 'Men', 'Mixed team', 'Women pairs'].map((event) => boardMatches(board(only), { event }));
  assert.deepEqual(fits('Women'), [true, false, false, false]);
  assert.deepEqual(fits('Men'), [false, true, false, false]);
  assert.deepEqual(fits('Team'), [false, false, true, true]);
  assert.deepEqual(fits(undefined), [true, true, true, true]);
  assert.deepEqual(options(small, { event: 'Men' }, 'competition', [board('Women')]).map(([v]) => v), ['Worlds']);
});
test('filters: a choice in use stays in its menu when only links match', () => {
  const want = { event: 'Women', age: 'Masters 30-34', competition: 'Finnish Championships' };
  assert.equal(rows.filter((r) => matches(r, want)).length, 0);
  assert.ok(boards.some((b) => boardMatches(b, want)));
  for (const key of Object.keys(want)) assert.ok(options(rows, want, key, boards).some(([v]) => v === want[key]), key);
});
test('results data: ids are unique, places are in order and nobody is listed twice in a podium', () => {
  assert.equal(new Set(results.map((r) => r.id)).size, results.length);
  for (const r of results) {
    // A source can leave a place out, but the winner is always there and places never go back.
    assert.equal(r.podium[0].place, 1, r.id);
    r.podium.forEach((p, i) => i && assert.ok(p.place >= r.podium[i - 1].place && p.place <= 3, r.id));
    assert.equal(new Set(r.podium.map((p) => p.name)).size, r.podium.length, r.id);
    if (r.level === 'national') assert.ok(r.podium.every((p) => p.country === r.country), r.id);
    for (const p of r.podium) assert.equal(p.name, p.name.trim().replace(/\s+/g, ' '), r.id);
  }
  const same = results.map((r) => [r.competition, r.year, r.division, r.gender, r.ageCategory].join('|'));
  assert.deepEqual(same.filter((x, i) => same.indexOf(x) !== i), []);
});
test('results data: only known age groups, and juniors only from official results', () => {
  const ages = [...new Set(results.map((r) => r.ageCategory))];
  // NOR3F's U20 follows its U18 class and matches IF3's 19-20.
  for (const a of ages) assert.match(a, /^(Senior|Junior (12 and under|13-14|15-16|17-18|19-20|21-22|U1[4-9]|U20|U23|youth)|Masters (3[05]|[4-9]\d)(-\d\d|\+)?)$/);
});
test('results data: never the same name in age groups that cannot be one person', () => {
  const born = new Map();
  for (const r of results) {
    const [, from, to] = r.ageCategory.match(/(\d\d)(?:-(\d\d)|\+)/) ?? [];
    if (from && r.division === 'Individual') for (const p of r.podium) {
      const k = `${p.name}, ${p.country}`;
      born.set(k, [...(born.get(k) ?? []), [r.year - (to ?? 99) - 1, r.year - from + 1, r.id]]);
    }
  }
  for (const [name, spans] of born) assert.ok(Math.max(...spans.map((s) => s[0])) <= Math.min(...spans.map((s) => s[1])), `${name}: ${spans.map((s) => s[2]).join(', ')}`);
});
/** Look-alikes that are two people, or that no source has settled. They stay apart. Check a new pair before adding it here. */
const OPEN = ['Adrian Kovacs|Adrián Kovács', 'Danielis Zachaževskis|Danielius Zachaževski', 'Anne Hellström|Claes Hellström', 'Cat Teel|Cathy Teel', 'Charles Antoine Hamel|Charles-Antoine Hamel', 'Elias Berntsen|Elias Silvik Berntsen', 'Helen Amhliden|Helene Amhliden', 'Ida Johansson|Åsa Johansson', 'Janne Naomi Rørvik|Janne Rørvik', 'Mikhael Orlov|Mikhail Orlov', 'Rodrigo Franco|Rodrigo Franco Medina', 'Roman Jantleev|Roman Jantleyev', 'Samanta Castro|Samanta Castro Herra', 'Verena Evelyn Reimers|Verena Reimers'];
test('results data: spellings that look alike have been checked', () => {
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/-/g, ' ');
  const far = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) row = row.reduce((next, up, j) => [...next, j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])) : i], []);
    return row[b.length];
  };
  const people = [...new Set(results.filter((r) => r.division === 'Individual').flatMap((r) => r.podium.map((p) => `${p.country}|${p.name}`)))].map((x) => x.split('|')).map(([country, name]) => ({ country, name, plain: plain(name), parts: plain(name).split(' ') }));
  const found = new Set();
  people.forEach((a, i) => people.slice(i + 1).forEach((b) => {
    if (a.country !== b.country) return;
    const inside = a.parts.every((x) => b.parts.includes(x)) || b.parts.every((x) => a.parts.includes(x));
    if (inside || (Math.abs(a.plain.length - b.plain.length) < 3 && far(a.plain, b.plain) < 3)) found.add([a.name, b.name].sort().join('|'));
  }));
  assert.deepEqual([...found].filter((x) => !OPEN.includes(x)), []);
});
test('leaderboard links: https, unique, and with the page that lists them', () => {
  assert.equal(new Set(boards.map((b) => b.url)).size, boards.length);
  for (const b of boards) {
    for (const url of [b.url, b.foundOn]) assert.equal(new URL(url).protocol, 'https:');
    assert.ok(b.groups.every((g) => ['Senior', 'Masters', 'Junior', 'Team'].includes(g)), b.url);
    assert.equal(b.level === 'national', Boolean(b.country), b.url);
    assert.ok([undefined, 'Women', 'Men', 'Team'].includes(b.only), b.url);
    if (b.groups.join() === 'Team') assert.equal(b.only, 'Team', b.url);
    if (/^(wo)?men$/.test(b.part ?? '')) assert.equal(b.only?.toLowerCase(), b.part, b.url);
  }
});
