// What the Git history says about the stories: when each one was merged, and what it was called before.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ARTICLES = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../../content/articles/', import.meta.url));

export { ARTICLES as dir };

/** For each story file: when it first came to the main branch, its earlier names, and every name with the time it got it. A story's own date can be weeks older.
 * @param {string} [dir]
 * @returns {Record<string, { date?: string, was: string[], names: [string, number][] }>} */
export function history(dir = ARTICLES) {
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
    for (const [kind, name, newName] of changes) {
      if (newName) files[newName] = { was: [...(before[name]?.was ?? []), name], names: [...(before[name]?.names ?? []), [newName, +new Date(date)]] };
      else files[name] ??= { date, was: [], names: [[name, +new Date(date)]] };
      // After a copy the old name belongs to a new story, from now on.
      if (kind.startsWith('C') && files[name] && files[name] === before[name]) files[name] = { ...files[name], names: [[name, +new Date(date)]] };
    }
  }
  return files;
}

/** The file that a story has now, if it was called `name` at some time between `from` and `to`. Another story can have taken over the name since. */
export function storyNamed(files, name, from, to = from) {
  const had = Object.entries(files).flatMap(([file, { names }]) => names.flatMap(([n, start], i) => (n === name && start <= to ? [{ file, start, end: names[i + 1]?.[1] ?? Infinity }] : []))).sort((a, b) => a.start - b.start);
  // A post can go out just after its story was renamed. Then nobody has the name any more, and the last one who had it is right.
  return (had.find((x) => from < x.end) ?? had.at(-1))?.file;
}
