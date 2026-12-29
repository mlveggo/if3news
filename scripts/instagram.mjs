// Posts newly published stories to Instagram, through Meta's official API.
//   npm run instagram    shows what would be posted, posts nothing
// With --post it posts. Only the workflow can do that, because the log of earlier posts is its own.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { altText, caption, whyNot } from '../src/lib/instagram.ts';
import { accountsFor, hashtagsFor, parseAccounts } from '../src/lib/tags.ts';
import { instagram, isOlderKind } from './lib/instagram-api.mjs';
import { openLog } from './lib/instagram-log.mjs';

const PER_DAY = 3;
/** A story that could not be posted within a week is old news, unless an editor has chosen it. This also stops a flood after a long break. */
const WAIT_DAYS = 7;

const { INSTAGRAM_FROM: from, INSTAGRAM_TOKEN: secret, GITHUB_TOKEN, GITHUB_STEP_SUMMARY } = process.env;
const dir = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../content/articles/', import.meta.url));
const site = new URL((process.env.BASE_PATH || '/if3news').replace(/\/*$/, '/'), process.env.SITE_URL || 'https://mlveggo.github.io');
const now = Date.now(), today = new Date(now).toISOString().slice(0, 10);

/** When each story file first came to the main branch. A story's own date can be weeks older. */
function added() {
  const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=off', '-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1e8 });
  // With a cut-off history every story would look new.
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') throw new Error('The full Git history is needed to tell new stories from old ones.');
  const dates = {};
  let date;
  // Newest first, so the oldest date wins. A renamed story is not a new one.
  for (const l of git('log', '--first-parent', '-m', '-M', '--diff-filter=A', '--relative', '--name-only', '--format=@%cI', '--', '.').split('\n')) {
    if (l.startsWith('@')) date = l.slice(1);
    else if (l) dates[l] = date;
  }
  return dates;
}

/** New stories first, in the order they came. Then the older ones an editor has chosen with "instagram: true", latest news first. */
async function stories(since) {
  const dates = added(), list = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md'))) {
    if (!dates[file]) continue;
    const [, front, ...body] = (await readFile(join(dir, file), 'utf8')).split(/^---$/m);
    const slug = file.slice(0, -3), data = parse(front), merged = +new Date(dates[file]), isNew = merged >= since;
    if (!data.draft && (isNew || data.instagram)) list.push({ ...data, body: body.join(''), slug, isNew, order: isNew ? merged : -new Date(data.date), url: new URL(`news/${slug}/`, site).href, picture: new URL(`instagram/${slug}.jpg`, site).href, why: whyNot(data) });
  }
  return list.sort((a, b) => b.isNew - a.isNew || a.order - b.order || a.slug.localeCompare(b.slug));
}

const json = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));

/** Instagram fetches the picture itself, so it has to be public first. */
async function isPublic(url) {
  const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30_000) }).catch(() => undefined);
  await res?.body?.cancel();
  return res?.status === 200 && /^image\/jpeg/.test(res.headers.get('content-type') ?? '');
}

/** Shows a post in the log and on the page of the workflow run. */
function show(s, text) {
  console.log(`\n${s.title}\n  Picture: ${s.picture}\n  Alt text: ${altText(s)}\n${text.split('\n').map((l) => `  | ${l}`).join('\n')}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `### ${s.title}\n\n<img src="${s.picture}" width="320" alt="">\n\n${text.split('\n').map((l) => `    ${l}`).join('\n')}\n\n`);
}

async function main() {
  const post = process.argv.includes('--post');
  if (from && !(/^\d{4}-\d\d-\d\d$/.test(from) && +new Date(from))) throw new Error('The variable INSTAGRAM_FROM must be a date such as 2027-01-15.');
  if (post && process.env.GITHUB_ACTIONS !== 'true') throw new Error('Posting only works from the workflow "Post to Instagram".');
  if (post && !from) return console.log('Posting to Instagram is off: the variable INSTAGRAM_FROM is not set.');
  if (post && !secret) return console.log('::warning::Nothing was posted: the secret INSTAGRAM_TOKEN is not set.');
  if (!post) console.log(`Dry run: nothing is posted.${from ? '' : ' INSTAGRAM_FROM is not set, so this shows what would happen if today were the start date.'}`);

  const log = GITHUB_TOKEN ? await openLog() : undefined;
  if (post) {
    await log.start();
    // The newer keys normally never expire. If one does, the daily run fails and says so.
    if (isOlderKind(secret.trim()) && await log.remind(now)) console.log('::warning::A new issue, "Renew the Instagram key", asks for a look at the age of the key.');
  } else if (!log) console.log('Without GITHUB_TOKEN the log is not read, so stories that are already posted can show up.');

  // Check the key even when there is nothing to post, so a problem shows up early.
  const ig = secret ? instagram(secret.trim()) : undefined; // GitHub gives an empty text for a missing secret
  const account = await ig?.account();
  if (account) console.log(`The key works, for the account ${account.username}.`);
  const captions = account ? await ig.captions(account.id).catch(() => []) : [];

  const done = log?.posted() ?? {};
  const all = await stories(Math.max(+new Date(from || today), now - WAIT_DAYS * 864e5));
  const chosen = new Set(all.filter((s) => s.instagram).map((s) => s.slug));
  const federations = await json('federations'), accounts = parseAccounts(await json('instagram'));
  const waiting = all.filter((s) => !(s.slug in done) && !captions.some((c) => c.includes(`/news/${s.slug}/`)));
  let left = PER_DAY - Object.values(done).filter((day) => day === today).length;

  for (const s of waiting) {
    if (s.why) { console.log(`::notice::Not posted: "${s.title}", because ${s.why}.`); continue; }
    if (left <= 0) { console.log(`Waits for another day, ${PER_DAY} a day is the limit: "${s.title}"`); continue; }
    const ready = await isPublic(s.picture), text = caption(s, s.url, accountsFor(s, federations, accounts), hashtagsFor(s));
    if (!ready) console.log(`${post ? 'Waits' : 'Would wait'} because its picture is not on the site yet: "${s.title}"`);
    if (!post) show(s, text);
    if (post && ready) {
      const container = await ig.prepare(account.id, { image_url: s.picture, caption: text, alt_text: altText(s) });
      // Written down before it is published. If anything breaks after this, the story is left for a person, never posted again.
      const entry = { slug: s.slug, title: s.title, url: s.url, day: today };
      await log.write(entry, chosen);
      let id;
      try {
        id = await ig.publish(account.id, container);
      } catch (e) {
        if ((await ig.status(container).catch(() => '')) !== 'PUBLISHED') throw new Error(`"${s.title}" may not have been posted. Look at the account, and see the issue "Instagram log". ${e.message}`);
      }
      await log.write({ ...entry, done: true, post: id && (await ig.address(id).catch(() => undefined)) }, chosen);
      console.log(`Posted: "${s.title}"`);
    }
    if (ready || !post) left--;
  }
  if (!waiting.length) console.log('No stories to post.');
}

await main().catch((e) => {
  console.log(`::error::${String(e.message).replace(/\s+/g, ' ')}`);
  process.exitCode = 1;
});
