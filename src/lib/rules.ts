import { z } from 'astro/zod';
import { day, language, line } from './media.ts';

const rule = z.strictObject({
  /** The address on our page: /rules/#id */
  id: z.string().regex(/^[a-z]+(-[a-z]+)*$/, 'small letters and hyphens only'),
  /** The document's own title, or IF3's name for it. An entry can also be a page with several documents. */
  name: line(90),
  /** What it is for, in our own words. Never IF3's text. */
  about: line(240),
  /** The year IF3 puts on it. Leave out when it has none. */
  edition: z.string().regex(/^20\d\d$/, 'must be a year, such as "2026"').optional(),
  file: z.enum(['PDF']),
  pages: z.int().positive().optional(),
  language: language.exclude(['zxx', 'und']),
  url: z.string().regex(/^https:\/\/functionalfitness\.sport\/([\w-]+\/)+$/, 'must be a page on functionalfitness.sport, not the file itself, because the file gets a new address with each version'),
  /** Help to find the right document on IF3's page. */
  tip: line(240).optional(),
  /** Set when IF3 has decided something newer than the document. `story` is our article about it. */
  outdated: z.strictObject({ text: line(320), story: z.string().regex(/^[\w-]+$/, 'must be the file name of a story, without .md') }).optional(),
  checkedOn: day,
});

export type Rule = z.infer<typeof rule>;

/** Checks data/rules.json. A mistake stops the build with a list of what is wrong. */
export function parseRules(raw: unknown, now = new Date()): Rule[] {
  const result = z.array(rule).min(1).safeParse(raw);
  const problems = result.success ? [] : result.error.issues.map(({ path: [i, ...rest], message }) => {
    const entry = (raw as { name?: string }[] | undefined)?.[Number(i)];
    return `${i === undefined ? 'the list' : `"${entry?.name ?? String(i)}"`}${rest.length ? `, ${rest.join('.')}` : ''}: ${message}`;
  });
  if (result.success) {
    for (const key of ['id', 'name'] as const) {
      const all = result.data.map((r) => r[key]);
      for (const x of new Set(all.filter((v, i) => all.indexOf(v) !== i))) problems.push(`"${x}" is listed twice`);
    }
    // One day of slack: it can already be tomorrow where the editor sits.
    const latest = new Date(+now + 864e5).toISOString().slice(0, 10);
    for (const r of result.data) if (r.checkedOn > latest) problems.push(`"${r.name}", checkedOn: ${r.checkedOn} is in the future`);
  }
  if (!result.success || problems.length) throw new Error(`data/rules.json is not valid:\n- ${problems.join('\n- ')}`);
  return result.data;
}
