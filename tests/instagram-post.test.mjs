import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parse } from 'yaml';
import { toArticle } from '../scripts/lib/submissions.mjs';
import { sourceAddress } from '../src/lib/post-link.ts';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const body = (fields) => Object.entries(fields).map(([k, v]) => `### ${k}\n\n${v}`).join('\n\n');
const news = (link, o = {}) => body({ Headline: 'Testland names its team', 'Original publisher': 'National federation', Organization: 'Test Federation', Category: 'National Federations', Region: 'Europe', Country: 'Testland', 'Original source URL': link, 'Publication date': '2026-12-20', 'Article text or summary': 'Ten athletes will travel to the championships.', ...o });
const front = (markdown) => parse(markdown.split(/^---$/m)[1]);

test('one Instagram post always has the same address', () => {
  const post = 'https://www.instagram.com/p/DfGMBV-Fl_f/', reel = 'https://www.instagram.com/reel/DfGMBV-Fl_f/';
  for (const link of [post, 'https://www.instagram.com/p/DfGMBV-Fl_f', 'http://instagram.com/p/DfGMBV-Fl_f/?igsh=abc123==&img_index=2', 'https://www.instagram.com/swe3f/p/DfGMBV-Fl_f/#x', 'https://m.instagram.com/some.name_1/p/DfGMBV-Fl_f/', 'https://instagr.am/p/DfGMBV-Fl_f/', 'https://www.instagram.com./p/DfGMBV-Fl_f/']) assert.equal(sourceAddress(link), post, link);
  for (const link of [reel, 'https://www.instagram.com/reels/DfGMBV-Fl_f/?igsh=1', 'https://www.instagram.com/swe3f/reel/DfGMBV-Fl_f/']) assert.equal(sourceAddress(link), reel, link);
});
test('an account, a Story or a link that hides where it leads is not a source', () => {
  for (const link of ['https://www.instagram.com/', 'https://www.instagram.com/swe3f/', 'https://www.instagram.com/swe3f/reels/', 'https://www.instagram.com/stories/swe3f/3400000000000000000/', 'https://www.instagram.com/stories/highlights/17900000000000000/', 'https://www.instagram.com/stories/reel/3400000000000000000/', 'https://www.instagram.com/stories/p/3400000000000000000/', 'https://www.instagram.com./swe3f/', 'https://www.instagram.com/share/p/BAbcdefgh1/', 'https://www.instagram.com/share/reel/BAbcdefgh1', 'https://www.instagram.com/reels/audio/123456789/', 'https://www.instagram.com/explore/tags/if3/']) assert.equal(sourceAddress(link), undefined, link);
});
test('links to other sites are left alone', () => {
  for (const link of ['https://swe3f.se/tack-martin/?a=1#b', 'https://notinstagram.com/swe3f', 'https://instagram.com.a.test/p/ABCDEFG/x', 'not a link']) assert.equal(sourceAddress(link), link);
});

test('an approved story from an Instagram post says so, and links to the post without tracking', () => {
  const data = front(toArticle(news('https://www.instagram.com/testfed/p/DfGMBV-Fl_f/?igsh=abc'), 1).markdown);
  assert.equal(data.sourceUrl, 'https://www.instagram.com/p/DfGMBV-Fl_f/');
  assert.equal(data.sourceName, 'Test Federation on Instagram');
  assert.equal(data.organization, 'Test Federation');
  assert.throws(() => toArticle(news('https://www.instagram.com/testfed/'), 1), /must go to one Instagram post/);
  assert.equal(front(toArticle(news('https://a.test/1'), 1).markdown).sourceName, 'Test Federation');
});

test('the form for Instagram posts: all needed, never published as it is, and the rules know its fields', async () => {
  const form = parse(await read('.github/ISSUE_TEMPLATE/instagram-post.yml'));
  const fields = form.body.filter((b) => ['input', 'textarea'].includes(b.type));
  for (const f of fields) assert.equal(f.validations.required, true, f.attributes.label);
  for (const box of form.body.find((b) => b.type === 'checkboxes').attributes.options) assert.equal(box.required, true, box.label);
  // GitHub puts the form's labels on everyone's issues, so none of them may start anything.
  assert.deepEqual(form.labels, ['needs-review']);

  const filled = body(Object.fromEntries(fields.map((f) => [f.attributes.label, 'https://www.instagram.com/p/DfGMBV-Fl_f/'])));
  assert.throws(() => toArticle(filled, 1), /not a finished story/);

  const rules = await read('docs/instagram-stories.md');
  assert.ok(rules.includes(`**${form.name}**`));
  for (const id of ['link', 'country', 'date']) assert.ok(rules.includes(`**${fields.find((f) => f.id === id).attributes.label}**`), id);
});

test('the example in the rules follows the rules', async () => {
  const example = parse((await read('docs/instagram-stories.md')).match(/```yaml\r?\n([\s\S]*?)```/)[1]);
  const federation = JSON.parse(await read('data/federations.json')).find((f) => f.id === example.federation);
  assert.deepEqual([federation.region, federation.country], [example.region, example.country]);
  assert.equal(example.sourceName, `${example.organization} on Instagram`);
  const link = example.sourceUrl.replace('CODE', 'DfGMBV-Fl_f');
  assert.equal(sourceAddress(link), link);
});
