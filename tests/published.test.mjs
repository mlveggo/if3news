import test from 'node:test';
import assert from 'node:assert/strict';
import { latestFirst, published } from '../src/lib/published.ts';

const day = (d) => new Date(d), iso = (p) => p.day.toISOString().slice(0, 10);
const story = (id, date, merged) => ({ id, data: { date: day(date) }, published: published(day(date), merged && +new Date(merged)) });

test('published: a story goes by the day it came out here, not by its source', () => {
  assert.equal(iso(published(day('2026-12-17'), +new Date('2027-01-02T15:09:51Z'))), '2027-01-02');
});

test('published: the first stories, and stories without a history, keep the date of the source', () => {
  assert.equal(iso(published(day('2026-05-13'), +new Date('2026-12-28T15:41:00Z'))), '2026-05-13');
  assert.equal(iso(published(day('2026-12-17'))), '2026-12-17');
});

test('published: never before the source, when it is already tomorrow there', () => {
  assert.equal(iso(published(day('2027-01-03'), +new Date('2027-01-02T23:30:00Z'))), '2027-01-03');
});

test('published: the latest story is on top, also within a day, and stories that came together go by source', () => {
  const list = [
    story('old', '2026-12-27', '2026-12-27T19:00:00Z'), story('austria', '2027-01-02', '2027-01-02T14:46:00Z'), story('ukraine', '2026-12-17', '2027-01-02T15:09:00Z'),
    story('adaptive', '2026-12-16', '2027-01-02T15:11:00Z'), story('b', '2026-12-30', '2026-12-31T08:00:00Z'), story('a', '2026-12-31', '2026-12-31T08:00:00Z'),
  ];
  assert.deepEqual(list.sort(latestFirst).map((s) => s.id), ['adaptive', 'ukraine', 'austria', 'a', 'b', 'old']);
});
