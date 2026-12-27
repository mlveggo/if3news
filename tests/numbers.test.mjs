import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { amount, asOfText, bySize, kindsOf, phrase, total } from '../src/lib/numbers.ts';

const fed = (country, numbers) => ({ data: { country, numbers } });
const n = (value, asOf = '2025', more = {}) => ({ value, asOf, ...more });

test('totals add one kind only and say how many federations they come from', () => {
  const feds = [fed('A', { clubs: n(10), members: n(500, '2023-01-17') }), fed('B', { clubs: n(5), active: n(70) }), fed('C', { licences: n(9) }), fed('D')];
  assert.deepEqual(total(feds, 'clubs'), { sum: 15, from: 2, text: '15', years: '2025' });
  assert.deepEqual(total(feds, 'members'), { sum: 500, from: 1, text: '500', years: '2023' });
  assert.equal(total(feds, 'active').sum, 70);
  assert.equal(total(feds, 'licences').sum, 9);
  assert.equal(total([fed('D')], 'clubs').from, 0);
});

test('totals leave out federations that also cover other sports', () => {
  const t = total([fed('A', { clubs: n(10) }), fed('B', { covers: 'gymnastics', clubs: n(450) })], 'clubs');
  assert.equal(t.sum, 10);
  assert.equal(t.from, 1);
});

test('a country with two federations is not counted twice', () => {
  const t = total([fed('A', { members: n(100) }), fed('A', { members: n(300) }), fed('B', { members: n(1) })], 'members');
  assert.equal(t.sum, 301);
  assert.equal(t.from, 2);
});

test('totals carry over "about" and "more than", and the span of years', () => {
  const more = n(1000, '2026-12-27', { qualifier: 'more than' }), about = n(5, '2023', { qualifier: 'about' });
  assert.equal(total([fed('A', { clubs: more }), fed('B', { clubs: n(5, '2024') })], 'clubs').text, 'At least 1,005');
  assert.equal(total([fed('A', { clubs: more }), fed('B', { clubs: about })], 'clubs').text, 'About 1,005');
  assert.equal(total([fed('A', { clubs: more }), fed('B', { clubs: about })], 'clubs').years, '2023–2026');
});

test('numbers read the way the source put them', () => {
  assert.equal(amount(n(40, '2026', { qualifier: 'more than' })), 'more than 40');
  assert.equal(phrase('clubs', n(1)), '1 club');
  assert.equal(phrase('active', n(2356)), '2,356 active in clubs');
  assert.equal(asOfText('2024'), '2024');
  assert.equal(asOfText('2023-01-17'), '17 January 2023');
  assert.deepEqual(kindsOf({ covers: 'x', licences: n(1), clubs: n(1) }), ['clubs', 'licences']);
  assert.deepEqual(kindsOf(undefined), []);
});

test('sorting by size puts the largest first and skips federations without a number', () => {
  const feds = [fed('Small', { members: n(5) }), fed('None'), fed('Big', { active: n(50) }), fed('Also small', { members: n(5) })];
  assert.deepEqual(bySize(feds, ['members', 'active']).map((r) => r.fed.data.country), ['Big', 'Also small', 'Small']);
  assert.equal(bySize(feds, ['members', 'active'])[0].kind, 'active');
});

test('every published number has a source, and the totals match the data', async () => {
  const feds = JSON.parse(await readFile(new URL('../data/federations.json', import.meta.url), 'utf8')).map((data) => ({ data }));
  for (const { data } of feds) for (const kind of kindsOf(data.numbers)) {
    const f = data.numbers[kind], where = `${data.country}, ${kind}`;
    assert.ok(Number.isInteger(f.value) && f.value > 0, where);
    assert.match(f.source.url, /^https:\/\//, where);
    assert.ok(f.source.name && f.source.checkedOn, where);
    assert.ok(f.asOf <= f.source.checkedOn, `${where}: refers to a date after it was checked`);
  }
  for (const kind of ['clubs', 'members', 'active', 'licences']) {
    const values = feds.filter((f) => !f.data.numbers?.covers && f.data.numbers?.[kind]).map((f) => f.data.numbers[kind].value);
    const t = total(feds, kind);
    assert.equal(t.from, values.length, kind);
    assert.equal(t.sum, values.reduce((a, b) => a + b, 0), kind);
  }
});
