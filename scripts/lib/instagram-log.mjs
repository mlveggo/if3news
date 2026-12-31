// The log of what has been posted is a closed GitHub issue, so nothing has to be saved in the
// repository. Only issues opened by the workflow count, because anyone can open an issue.
import { gh, issuesWith, openIssue } from './github.mjs';

const BOT = 'github-actions[bot]', LABEL = 'instagram', LOG = '<!-- instagram-log -->', KEY = '<!-- instagram-key -->';
const KEEP = 150, REMIND_AFTER_DAYS = 45, KEY_DAYS = 60;
const intro = `${LOG}
Stories the site has posted to Instagram. The workflow reads this list so that it never posts a story twice by itself, so please do not delete this issue.

A line that says **check by hand** means Instagram never confirmed the post. Look at the account. If the post is not there, delete the line, so that the story can be posted again.
`;

const plain = (s) => s.replace(/[\[\]<>@`]/g, '').replace(/\s+/g, ' ');
const line = (p) => `- ${p.day} ${p.time} UTC [${plain(p.title)}](${p.url}): ${p.post ? `[posted](${p.post})` : p.done ? 'posted' : '**check by hand**'} <!-- ${p.slug} -->`;

/** [slug, day] for every line in the log, newest first. */
const entries = (body) => [...body.matchAll(/^- (\d{4}-\d\d-\d\d) .*<!-- (\S+) -->\s*$/gm)].map((m) => [m[2], m[1]]);
/** { slug: day } for every story in the log, with the newest day. */
export const readLog = (body) => Object.fromEntries(entries(body).reverse());

/**
 * The posts that are on the account for certain, in its order: the latest one first. Each has the name the story
 * had then, and when that was, from and to. The first lines in the log have only the day.
 */
export const postOrder = (body) => [...body.matchAll(/^- (\d{4}-\d\d-\d\d)(?: (\d\d:\d\d) UTC)? .*<!-- (\S+) -->\s*$/gm)]
  .filter(([text]) => !/: \*\*check by hand\*\* <!-- \S+ -->\s*$/.test(text))
  .map(([, day, time, slug]) => {
    const from = Date.parse(`${day}T${time ?? '00:00'}Z`);
    return { slug, from, to: from + (time ? 6e4 : 864e5) - 1 };
  });

export async function openLog() {
  const mine = (await issuesWith(LABEL)).filter((i) => i.user?.login === BOT);
  let log = mine.filter((i) => i.body?.startsWith(LOG)).sort((a, b) => a.number - b.number)[0];
  const save = (body) => gh(`/issues/${log.number}`, { method: 'PATCH', body: JSON.stringify({ body }) });
  return {
    posted: () => readLog(log?.body ?? ''),
    order: () => postOrder(log?.body ?? ''),
    /** How many posts were made that day, by the queue and by hand. */
    count: (day) => entries(log?.body ?? '').filter((e) => e[1] === day).length,
    /**
     * Adds a line for a post. Once the post is confirmed, that line is replaced. A story that is posted
     * again gets a line of its own, so the older one still counts if a person deletes the new one.
     * Old lines are dropped, except for the stories in `keep`, which could be posted again.
     */
    async write(post, keep) {
      const lines = log.body.match(/^- .*$/gm) ?? [];
      const waiting = post.done ? lines.indexOf(line({ ...post, done: false, post: undefined })) : -1;
      if (waiting >= 0) lines.splice(waiting, 1);
      const kept = lines.filter((l, i) => i < KEEP - 1 || keep.has(l.match(/<!-- (\S+) -->\s*$/)?.[1]));
      log.body = `${intro}\n${[line(post), ...kept].join('\n')}\n`;
      await save(log.body);
    },
    /** Creates the log the first time, already closed so that it is not in the way. */
    async start() {
      if (log) return;
      log = await openIssue({ title: 'Instagram log', body: intro, labels: [LABEL] });
      log.body = intro;
      await gh(`/issues/${log.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
    },
    /**
     * Opens an issue in good time before a key that lasts 60 days expires. Closing that issue means
     * "the key is new". Nobody has said so the first time, so then it asks at once.
     */
    async remind(now) {
      const earlier = mine.filter((i) => i.body?.startsWith(KEY));
      if (earlier.some((i) => i.state === 'open')) return;
      const days = earlier.length ? Math.floor((now - Math.max(...earlier.map((i) => +new Date(i.closed_at)))) / 864e5) : undefined;
      if (days !== undefined && days < REMIND_AFTER_DAYS) return;
      await openIssue({
        title: 'Renew the Instagram key',
        labels: [LABEL],
        body: `${KEY}
The key that lets the site post to Instagram lasts ${KEY_DAYS} days, and ${days === undefined ? 'the site cannot see how old it is' : `it is about ${days} days old`}.

1. Make a new key and save it over the old one. The README has [the steps](../blob/main/README.md#renew-the-instagram-key).${days === undefined ? ' Skip this if you made the key less than ten days ago.' : ''}
2. **Then close this issue.** That starts the count again.

If the key runs out, stories stay off Instagram until there is a new one. Nothing else breaks. Never paste the key here, this page is public.`,
      });
      return true;
    },
  };
}
