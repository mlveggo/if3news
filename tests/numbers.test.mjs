import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { amount, bySize, isYearOrDay, KINDS, phrase, rank, total, withNumbers, yearLabel } from '../src/lib/numbers.ts';

const fig = (count, more = {}) => ({ count, precision: 'exact', counted: false, says: 'x', source: { name: 'x', url: 'https://a.test/', checkedOn: new Date('2026-12-27') }, ...more });
const fed = (country, numbers) => ({ data: { country, numbers } });
const feds = [
  fed('Aland', { clubs: fig(50), members: fig(2000) }),
  fed('Bland', { clubs: fig(40, { precision: 'more-than' }), individuals: fig(180) }),
  fed('Cland', { clubs: fig(9), members: fig(264123, { covers: 'all gymnastics' }) }),
  fed('Dland'),
];

test('totals: each kind on its own, wider figures left out, coverage counted', () => {
  assert.deepEqual(total(feds, 'clubs'), { count: 99, precision: 'about', from: 3 });
  assert.deepEqual(total(feds, 'members'), { count: 2000, precision: 'exact', from: 1 });
  assert.deepEqual(total(feds, 'individuals'), { count: 180, precision: 'exact', from: 1 });
  assert.deepEqual(total([fed('Dland')], 'clubs'), { count: 0, precision: 'exact', from: 0 });
  assert.equal(withNumbers(feds).length, 3);
});
test('two federations in one country are not added together', () => {
  const two = [fed('Aland', { members: fig(300) }), fed('Aland', { members: fig(500) }), fed('Bland', { members: fig(10) })];
  assert.deepEqual(total(two, 'members'), { count: 510, precision: 'exact', from: 2 });
});
test('by size: biggest first, wider figures after them, no figure last', () => {
  assert.deepEqual(bySize(feds, 'clubs').map((f) => f.data.country), ['Aland', 'Bland', 'Cland', 'Dland']);
  assert.deepEqual(bySize(feds, 'members').map((f) => f.data.country), ['Aland', 'Cland', 'Bland', 'Dland']);
  assert.ok(rank(fig(1)) > rank(fig(264123, { covers: 'all gymnastics' })) && rank(fig(1, { covers: 'x' })) > rank());
});
test('wording says more than and about when the source does', () => {
  assert.equal(phrase('clubs', fig(40, { precision: 'more-than' })), 'more than 40 clubs');
  assert.equal(phrase('clubs', fig(1)), '1 club');
  assert.equal(phrase('members', fig(264123, { covers: 'all gymnastics' })), '264,123 club members (all gymnastics)');
  assert.equal(amount({ count: 1200, precision: 'about' }), 'about 1,200');
});
test('a bare year is the source’s own, never the year we looked', () => {
  assert.equal(yearLabel(fig(1, { asOf: '2024-12-31' })), '2024');
  assert.equal(yearLabel(fig(1, { asOf: '2025', counted: true })), '2025');
  assert.equal(yearLabel(fig(1)), 'Checked 2026');
  assert.equal(yearLabel(fig(1, { counted: true })), 'Counted 2026');
});
test('only years and days that exist are accepted', () => {
  for (const ok of ['2025', '2025-12-31', '2024-02-29']) assert.ok(isYearOrDay(ok), ok);
  for (const bad of ['2025-13-01', '2025-02-31', '2025-02-29', '2025-00-10', '2025-1-1', '2025-12', '25', '', '2025-12-31T10:00']) assert.ok(!isYearOrDay(bad), bad);
});

test('the published data: every number has a source, a date that makes sense, and is added up once', async () => {
  const list = JSON.parse(await readFile(new URL('../data/federations.json', import.meta.url), 'utf8'));
  const all = list.filter((f) => f.numbers);
  assert.ok(all.length > 0);
  assert.equal(new Set(all.map((f) => f.country)).size, all.length, 'one federation with numbers per country');
  const sum = {};
  for (const f of all) for (const [kind, n] of Object.entries(f.numbers)) {
    const at = `${f.id} ${kind}`;
    assert.ok(KINDS.some((k) => k.id === kind), at);
    assert.ok(Number.isInteger(n.count) && n.count > 0, at);
    assert.match(n.source.url, /^https?:\/\//, at);
    assert.doesNotMatch(n.source.url, /circle21|knownandknowable/, at);
    assert.ok(n.source.name && n.says, at);
    assert.ok(n.source.checkedOn <= new Date().toISOString().slice(0, 10), `${at}: checked in the future`);
    if (n.asOf) assert.ok(isYearOrDay(n.asOf) && n.asOf <= n.source.checkedOn, `${at}: refers to a day after we checked`);
    if (!n.covers) sum[kind] = (sum[kind] ?? 0) + n.count;
  }
  const loaded = list.map((f) => ({ data: { ...f, numbers: f.numbers && Object.fromEntries(Object.entries(f.numbers).map(([k, n]) => [k, { precision: 'exact', ...n }])) } }));
  for (const k of KINDS) assert.equal(total(loaded, k.id).count, sum[k.id] ?? 0, k.id);
});
