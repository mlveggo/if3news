// What the Git history says about the stories: when each one was merged, and what it was called before.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const dir = process.env.ARTICLES_DIR ?? fileURLToPath(new URL('../../content/articles/', import.meta.url));

/** For each story file: when it first came to the main branch, and its earlier names. A story's own date can be weeks older. */
export function history() {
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
