// Posts newly published stories to Instagram, through Meta's official API.
//   npm run instagram    shows what would be posted, posts nothing
// With --post it posts. Only the workflow can do that, because the log of earlier posts is its own.
// INSTAGRAM_STORY picks one story instead of the queue, and INSTAGRAM_AGAIN=true allows one that is already posted.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { altText, caption, isRecent, whyNot } from '../src/lib/instagram.ts';
import { accountsFor, hashtagsFor, parseAccounts } from '../src/lib/tags.ts';
import { instagram, isOlderKind, Refused } from './lib/instagram-api.mjs';
import { openLog } from './lib/instagram-log.mjs';

const PER_DAY = 3;
/** A story that could not be posted within a week is old news, unless an editor has chosen it. This also stops a flood after a long break. */
const WAIT_DAYS = 7;

const { INSTAGRAM_FROM: from, INSTAGRAM_TOKEN: secret, GITHUB_TOKEN, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
const dir = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../content/articles/', import.meta.url));
const site = new URL((process.env.BASE_PATH || '/if3news').replace(/\/*$/, '/'), process.env.SITE_URL || 'https://mlveggo.github.io');
/** What an editor typed to post one story by hand: its address on the site, or only the last part of it. */
const typed = process.env.INSTAGRAM_STORY?.trim(), again = process.env.INSTAGRAM_AGAIN === 'true';
// Only a website's name may come before /news/, so that a path such as ../news/a/ is refused and never read as a story.
const one = typed?.replace(/[?#].*$/s, '').replace(/^(https?:\/\/[^\s/]+|[a-z\d-]+(\.[a-z\d-]+)+)?(\/if3news)?\/news\//i, '').replace(/\/$/, '');
const now = Date.now(), today = new Date(now).toISOString().slice(0, 10);

/** For each story file: when it first came to the main branch, and its earlier names. A story's own date can be weeks older. */
function history() {
  const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=off', '-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1e8 });
  // With a cut-off history every story would look new.
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') throw new Error('The full Git history is needed to tell new stories from old ones.');
  const files = {};
  // Oldest first, and the first date counts, also for a story that was removed and put back. A renamed story gets no date, so it is never a new one.
  // With -B Git also sees a rename (R) when another story takes over the old name in the same commit. If that is a new story, Git calls it a copy (C).
  for (const commit of git('log', '--reverse', '--first-parent', '-m', '-B', '-M', '--diff-filter=ACR', '--relative', '--name-status', '--format=@%cI', '--', '.').split(/^@/m).slice(1)) {
    const [date, ...lines] = commit.split('\n'), before = { ...files };
    const changes = lines.filter(Boolean).map((l) => l.split('\t'));
    for (const [kind, name] of changes) if (kind.startsWith('R')) delete files[name];
    for (const [, name, newName] of changes) {
      if (newName) files[newName] = { was: [...(before[name]?.was ?? []), name] };
      else files[name] ??= { date, was: [] };
    }
  }
  return files;
}

/** Every story. New ones first, in the order they came. Then the older ones, latest news first. */
async function stories(since) {
  const files = history(), list = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md'))) {
    if (!files[file]) continue;
    const { date, was } = files[file];
    const [, front, ...body] = (await readFile(join(dir, file), 'utf8')).split(/^---$/m);
    const slug = file.slice(0, -3), data = parse(front), merged = +new Date(date), isNew = merged >= since;
    list.push({ ...data, body: body.join(''), slug, slugs: [file, ...was].map((f) => f.slice(0, -3)), isNew, order: isNew ? merged : -new Date(data.date), url: new URL(`news/${slug}/`, site).href, picture: new URL(`instagram/${slug}.jpg`, site).href, why: whyNot(data) });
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
  console.log(`\n${s.title}\n  Picture: ${s.picture}\n  Alt text: ${altText(s, site)}\n${text.split('\n').map((l) => `  | ${l}`).join('\n')}\n`);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `### ${s.title}\n\n<img src="${s.picture}" width="320" alt="">\n\n${text.split('\n').map((l) => `    ${l}`).join('\n')}\n\n`);
}

/** Reports a problem and marks the run as failed, so that GitHub sends the editor an email. */
function fail(text) {
  console.log(`::error::${text.replace(/\s+/g, ' ')}`);
  process.exitCode = 1;
}

async function main() {
  const post = process.argv.includes('--post'), early = Boolean(from) && now < +new Date(from);
  // Having nothing to post is fine for the queue, but not when an editor asked for one story.
  const nothing = (text, mark = '') => (typed ? fail(text) : console.log(mark + text));
  if (typed && !/^[a-z\d-]+$/i.test(one)) throw new Error('The story must be its address on the site, or the last part of that address, with only letters, digits and hyphens.');
  if (again && !typed) throw new Error('"Post it again" only works together with a story.');
  if (from && !(/^\d{4}-\d\d-\d\d$/.test(from) && +new Date(from))) throw new Error('The variable INSTAGRAM_FROM must be a date such as 2027-01-15.');
  if (post && process.env.GITHUB_ACTIONS !== 'true') throw new Error('Posting only works from the workflow "Post to Instagram".');
  if (post && !from) return nothing('Posting to Instagram is off: the variable INSTAGRAM_FROM is not set.');
  if (post && !secret) return nothing('Nothing was posted: the secret INSTAGRAM_TOKEN is not set.', '::warning::');
  if (!post) console.log(`Dry run: nothing is posted.${early ? ` Posting starts on ${from}, so this shows what would be posted then.` : from ? '' : ' INSTAGRAM_FROM is not set, so this shows what would happen if today were the start date.'}`);

  const log = GITHUB_TOKEN ? await openLog() : undefined;
  if (post && !early) {
    await log.start();
    // The newer keys normally never expire. If one does, the daily run fails and says so.
    if (isOlderKind(secret.trim()) && await log.remind(now)) console.log('::warning::A new issue, "Renew the Instagram key", asks for a look at the age of the key.');
  } else if (!post && !log) console.log('Without GITHUB_TOKEN the log is not read, so stories that are already posted can show up.');

  // Check the key even when there is nothing to post, so a problem shows up early.
  const ig = secret ? instagram(secret.trim()) : undefined; // GitHub gives an empty text for a missing secret
  const account = await ig?.account();
  if (account) console.log(`The key works, for the account ${account.username}.`);
  if (post && early) return nothing(`Nothing is posted yet: posting to Instagram starts on ${from}.`);
  const captions = account ? await ig.captions(account.id).catch(() => []) : [];

  const done = log?.posted() ?? {};
  const all = await stories(Math.max(+new Date(from || today), now - WAIT_DAYS * 864e5));
  // The log has to remember every story that could be posted again.
  const keep = new Set(all.filter((s) => s.instagram || isRecent(s.date)).flatMap((s) => s.slugs));
  const federations = await json('federations'), accounts = parseAccounts(await json('instagram'));
  const earlier = (s) => {
    const slug = s.slugs.find((x) => x in done);
    if (slug) return `it is already in the issue "Instagram log", from ${done[slug]}`;
    if (s.slugs.some((x) => captions.some((c) => c.includes(`/news/${x}/`)))) return 'it is already on the account';
  };
  let waiting = all.filter((s) => !s.draft && (s.isNew || s.instagram) && !earlier(s));
  let left = PER_DAY - (log?.count(early ? from : today) ?? 0);
  if (typed) {
    const s = all.find((x) => x.slug === one);
    if (!s) return fail(`There is no story with the address /news/${one}/.`);
    const why = s.draft ? 'it is a draft' : s.why ?? (again ? undefined : earlier(s));
    if (why) return fail(`"${s.title}" cannot be posted, because ${why}.${s.draft || s.why ? '' : ' To post it once more on purpose, also tick "Post it again".'}`);
    [waiting, left] = [[s], 1];
  }

  for (const s of waiting) {
    if (s.why) { console.log(`::notice::Not posted: "${s.title}", because ${s.why}.`); continue; }
    if (left <= 0) { console.log(`Waits for another day, ${PER_DAY} a day is the limit: "${s.title}"`); continue; }
    const ready = await isPublic(s.picture), text = caption(s, s.url, accountsFor(s, federations, accounts), hashtagsFor(s));
    if (!ready) nothing(typed ? `"${s.title}" cannot be posted, because its picture is not on the site yet.` : `${post ? 'Waits' : 'Would wait'} because its picture is not on the site yet: "${s.title}"`);
    if (!post) show(s, text);
    if (post && ready) {
      let container;
      try {
        container = await ig.prepare(account.id, { image_url: s.picture, caption: text, alt_text: altText(s, site) });
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        // Nothing was published, so the story is not written down, and the next one gets its place.
        fail(`"${s.title}" was not posted. ${e.message}.${typed ? '' : ' The next run tries it again. To stop that, add "instagram: false" to the story.'}`);
        continue;
      }
      // Written down before it is published. If anything breaks after this, the story is left for a person, never posted again.
      const entry = { slug: s.slug, title: s.title, url: s.url, day: today };
      await log.write(entry, keep);
      let id;
      try {
        id = await ig.publish(account.id, container);
      } catch (e) {
        if ((await ig.status(container).catch(() => '')) !== 'PUBLISHED') throw new Error(`"${s.title}" may not have been posted. Look at the account, and see the issue "Instagram log". ${e.message}`);
      }
      await log.write({ ...entry, done: true, post: id && (await ig.address(id).catch(() => undefined)) }, keep);
      console.log(`Posted: "${s.title}"`);
      // Tells the workflow to publish the site again, so that the page /instagram/ starts with this story.
      if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, 'posted=true\n');
    }
    if (ready || !post) left--;
  }
  if (!waiting.length) console.log('No stories to post.');
}

await main().catch((e) => fail(String(e.message)));
