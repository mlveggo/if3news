import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseRules } from '../src/lib/rules.ts';

const rule = { id: 'rulebook', name: 'Rulebook', about: 'How competitions are run.', edition: '2026', file: 'PDF', pages: 58, language: 'en', url: 'https://functionalfitness.sport/sport/rulebook/', checkedOn: '2026-01-03' };
const now = new Date('2026-01-03T12:00:00Z');
const parse = (change = {}, ...more) => parseRules([{ ...rule, ...change }, ...more], now);

test('data/rules.json is valid, and its stories exist', async () => {
  const rules = parseRules(JSON.parse(await readFile(new URL('../data/rules.json', import.meta.url), 'utf8')));
  assert.ok(rules.length);
  for (const { outdated } of rules) if (outdated) assert.ok(existsSync(new URL(`../content/articles/${outdated.story}.md`, import.meta.url)), outdated.story);
});
test('rules: a good entry passes, with or without the optional parts', () => {
  assert.equal(parse()[0].name, 'Rulebook');
  assert.equal(parse({ edition: undefined, pages: undefined, tip: 'Tap the picture.', outdated: { text: 'IF3 has changed this.', story: 'a-story' } }).length, 1);
});
test('rules: links go to a page on IF3’s site, never to a file or another site', () => {
  for (const url of [
    'https://functionalfitness.sport/wp-content/uploads/2026/02/Rulebook.pdf',
    'http://functionalfitness.sport/sport/rulebook/',
    'https://functionalfitness.sport.evil.test/sport/rulebook/',
    'https://example.org/functionalfitness.sport/',
    'https://functionalfitness.sport/',
    'javascript:alert(1)',
  ]) assert.throws(() => parse({ url }), /"Rulebook", url: must be a page on functionalfitness\.sport/, url);
});
test('rules: bad entries stop the build and name the entry', () => {
  const bad = [
    { name: '' },
    { about: undefined },
    { about: '<b>Bold</b>' },
    { about: 'x'.repeat(241) }, // long enough to be IF3's own text
    { edition: 'latest' },
    { file: 'pdf' },
    { pages: 0 },
    { language: 'xx' },
    { language: 'und' }, // "not checked" is for videos
    { id: 'Rule book' },
    { checkedOn: undefined },
    { checkedOn: '2026-02-30' },
    { checkedOn: '2026-02-01' }, // checked in the future
    { outdated: { text: 'IF3 has changed this.' } }, // no story to back it up
    { outdated: { text: 'IF3 has changed this.', story: '../about' } },
    { version: '2' }, // no unknown fields
  ];
  for (const change of bad) assert.throws(() => parse(change), /data\/rules\.json is not valid/, JSON.stringify(change));
  assert.throws(() => parse({ pages: 0 }), /"Rulebook", pages/);
});
test('rules: nothing is listed twice, and the file has the right shape', () => {
  assert.throws(() => parse({}, { ...rule, name: 'Another' }), /"rulebook" is listed twice/);
  assert.throws(() => parse({}, { ...rule, id: 'another' }), /"Rulebook" is listed twice/);
  for (const raw of [undefined, null, {}, [], [null]]) assert.throws(() => parseRules(raw, now), /not valid/);
});
