import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { APART, athleteTable, medalRows } from '../src/lib/medals.ts';
import { counts, groups, KEYS, matches, options, rankings } from '../src/lib/results.ts';

const results = JSON.parse(await readFile(new URL('../data/results.json', import.meta.url), 'utf8'));
const pod = (id, year, places, more = {}) => ({ id, competition: 'Worlds', level: 'world', year, country: 'X', division: 'Individual', ageCategory: 'Senior', gender: 'Women', podium: places.map(([place, name, country]) => ({ place, name, country })), ...more });

test('every choice in a filter leaves exactly the podiums its count promises', () => {
  for (const want of [{}, { year: '2024' }, { country: 'Norway', event: 'Women' }, { age: 'Masters', competition: 'IF3 Super World Championships' }]) {
    for (const key of KEYS) {
      const n = counts(results, want, key);
      for (const v of options(results, key)) assert.equal(results.filter((r) => matches(r, { ...want, [key]: v })).length, n.get(v) ?? 0, `${key} ${v}`);
    }
  }
});

test('the country filter means people on the podium, not the host', () => {
  const r = pod('a', 2025, [[1, 'Ann', 'A']]);
  assert.ok(matches(r, { country: 'A' }));
  assert.ok(!matches(r, { country: 'X' }));
});

test('an age family covers its age groups, and only those', () => {
  const r = pod('a', 2025, [[1, 'Ann', 'A']], { ageCategory: 'Masters 40-44' });
  assert.ok(matches(r, { age: 'Masters' }) && matches(r, { age: 'Masters 40-44' }));
  assert.ok(!matches(r, { age: 'Masters 45-49' }) && !matches(r, { age: 'Senior' }));
  assert.deepEqual(options([r, pod('b', 2025, []), pod('c', 2025, [], { ageCategory: 'Junior 19-20' })], 'age'), ['Senior', 'Junior', 'Junior 19-20', 'Masters', 'Masters 40-44']);
});

test('grouping keeps every podium, newest first, seniors before age groups, nationals last', () => {
  const g = groups(results);
  assert.equal(g.flat().length, results.length);
  assert.deepEqual(g.slice(0, 3).map(([r]) => `${r.competition} ${r.year}`), ['IF3 World Championships 2026', 'IF3 Masters World Championships 2026', 'Swedish Championships 2026']);
  assert.deepEqual(g[0].slice(0, 3).map((r) => `${r.ageCategory} ${r.gender}`), ['Senior Women', 'Senior Men', 'Senior Mixed']);
});

test('athletes are joined on name and country only', () => {
  const t = athleteTable([pod('a', 2025, [[1, 'Ann Berg', 'A'], [2, 'Ann Berg', 'B']]), pod('b', 2024, [[1, 'Ann Berg', 'A'], [2, 'Anne Berg', 'A']])]);
  assert.deepEqual(t.map((a) => [a.name, a.country, a.years, a.medals]), [['Ann Berg', 'A', [2024, 2025], [2, 0, 0]], ['Ann Berg', 'B', [2025], [0, 1, 0]], ['Anne Berg', 'A', [2024], [0, 1, 0]]]);
});

test('IF3 profiles decide the exceptions, and each one is still in the data', () => {
  const { athletes } = rankings(results);
  const rows = (who) => athletes.filter((a) => `${a.name}, ${a.country}` === who);
  for (const who of APART) assert.ok(rows(who).length > 1 && rows(who).every((a) => a.medals.reduce((x, y) => x + y) === 1), who);
  assert.equal(rows('Johanna Goransson, Sweden').length, 0);
  assert.deepEqual(rows('Johanna Göransson, Sweden').map((a) => a.years), [[2023, 2024]]);
});

test('national medals never reach the country table and never mix with international ones', () => {
  const world = pod('w', 2025, [[1, 'Ann', 'A']]), home = pod('n', 2025, [[1, 'Ann', 'A']], { level: 'national' }), team = pod('t', 2025, [[1, 'Team A', 'A']], { division: 'Team' });
  const both = rankings([world, home, team]);
  assert.deepEqual(both.countries.map((c) => [c.name, c.medals]), [['A', [2, 0, 0]]]);
  assert.deepEqual(both.athletes.map((a) => [a.name, a.medals]), [['Ann', [1, 0, 0]]]);
  const only = rankings([home]);
  assert.ok(only.national);
  assert.deepEqual([only.countries.length, only.athletes[0].medals], [0, [1, 0, 0]]);
});

test('with a country chosen, the tables show that country only', () => {
  const { countries, athletes } = rankings(results.filter((r) => matches(r, { country: 'Norway' })), 'Norway');
  assert.deepEqual(countries.map((c) => c.name), ['Norway']);
  assert.deepEqual(countries[0].medals, rankings(results).countries.find((c) => c.name === 'Norway').medals);
  assert.ok(athletes.length > 10 && athletes.every((a) => a.country === 'Norway'));
});

test('table rows share a rank on equal medals and escape names', () => {
  const html = medalRows([{ name: 'A', medals: [1, 0, 0] }, { name: '<b>', medals: [1, 0, 0] }, { name: 'C', medals: [0, 1, 0] }]);
  assert.deepEqual([...html.matchAll(/<tr><td>(\d+)/g)].map((m) => m[1]), ['1', '1', '3']);
  assert.ok(!html.includes('<b>'));
});

test('no under-18 podiums', () => assert.deepEqual(results.filter((r) => /youth|1[0-8]\b/i.test(r.ageCategory)), []));
