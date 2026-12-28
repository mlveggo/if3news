// Turns an approved issue into an article file. Reads the issue from the
// workflow's event file, so submitted text never passes through a shell.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { toArticle } from './lib/submissions.mjs';

const { issue } = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
const federations = JSON.parse(await readFile(new URL('../data/federations.json', import.meta.url), 'utf8'));
try {
  const a = toArticle(issue.body ?? '', issue.number, federations);
  await writeFile(new URL(`../content/articles/${a.slug}.md`, import.meta.url), a.markdown);
  await appendFile(process.env.GITHUB_OUTPUT, `ok=true\nslug=${a.slug}\n`);
  await writeFile(process.env.PR_BODY, `From submission #${issue.number}. Merging publishes the story.\n\nCloses #${issue.number}\n\nCheck before merging:\n\n- [ ] The source link opens and supports the text\n- [ ] The label is right: official, federation, organizer, independent or summary\n- [ ] Names, date and country are correct\n- [ ] The text is in our own words, or we have permission\n${a.images ? '- [ ] The submission mentions images. Add them by hand, with credit and permission.\n' : ''}`);
} catch (e) {
  await appendFile(process.env.GITHUB_OUTPUT, 'ok=false\n');
  await writeFile(process.env.PR_BODY, `This can’t be turned into a story yet:\n\n${e.message.split('\n').map((l) => `- ${l}`).join('\n')}\n\nEdit the submission, then add the \`approved\` label again.\n`);
}
