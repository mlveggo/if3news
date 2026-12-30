// Web hosts now and then turn GitHub's computers away for a few hours, and then
// let them in again. So a site we cannot read counts as a failure only when it
// has lasted about a day. The file in UNREADABLE_FILE remembers since when.
// Without that memory, as on your own computer, every failure counts at once.
import { readFile, writeFile } from 'node:fs/promises';

// Less than a day: the results check runs once a day, not on the minute, and its second miss must count.
const PATIENCE = 20 * 36e5;

/** A mistake in our own list of sites. Waiting does not mend that, so it is a failure at once. */
export function mistake(url, pattern = '', flags) {
  if (!/^https?:\/\//.test(url) || !URL.canParse(url)) return 'url is not a web address';
  try { new RegExp(pattern, flags); } catch (e) { return e.message; }
}

export async function unreadable(file = process.env.UNREADABLE_FILE, now = Date.now()) {
  const before = file ? await readFile(file, 'utf8').then(JSON.parse).catch(() => null) : null;
  const still = {};
  let failed = false;
  return {
    /** Call when a site could not be read. */
    missed({ id, name }, error) {
      const t = Date.parse(before?.[id]), since = t <= now ? t : now;
      still[id] = new Date(since).toISOString();
      const why = String(error.message).replace(/\s+/g, ' ');
      if (before && now - since < PATIENCE) return console.log(`::warning::${name}: could not be read, the next run tries again: ${why}`);
      failed = true;
      console.log(`::error::${name}: ${why}${since < now ? ` (not readable since ${still[id].slice(0, 16).replace('T', ' ')} UTC)` : ''}`);
    },
    /** Call at the end, with the number of sites. Saves the memory and says whether the run failed. */
    async done(total) {
      if (file) await writeFile(file, JSON.stringify(still));
      if (!failed && total && Object.keys(still).length === total) {
        failed = true;
        console.log('::error::No site at all could be read, so the problem is probably on our side.');
      }
      return failed;
    },
  };
}
