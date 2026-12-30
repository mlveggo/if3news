// Prints which stories are on Instagram, latest post first, as a variable for the build:
//   node scripts/instagram-order.mjs >> "$GITHUB_ENV"
// The page /instagram/ then has the same order as the account. Without it the page goes by the date of the news.
import { openLog } from './lib/instagram-log.mjs';
import { history } from './lib/story-history.mjs';

try {
  // The log has the name a story had when it was posted. The page needs the name it has now.
  const files = history(), renamed = new Map(Object.entries(files).flatMap(([file, { was }]) => was.map((old) => [old, file])));
  const slugs = (await openLog()).order().map((s) => (files[`${s}.md`] ? s : renamed.get(`${s}.md`)?.slice(0, -3) ?? s)).filter((s) => /^[a-z\d-]+$/i.test(s));
  console.log(`INSTAGRAM_ORDER=${[...new Set(slugs)].join(' ')}`);
} catch (e) {
  // Not worth stopping the site for.
  console.error(`::warning::The log of Instagram posts could not be read, so the page /instagram/ goes by date. ${String(e.message).replace(/\s+/g, ' ')}`);
}
