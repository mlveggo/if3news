// Which Instagram accounts and hashtags go with a story. Everyone tagged gets a notification, so only
// accounts we have seen on an official page or the owner's own page are used: the federations' are in
// data/federations.json, and all others in data/instagram.json. A name without an account is not tagged.
import { z } from 'astro/zod';

const line = z.string().trim().min(2).max(160);
const accounts = z.array(
  z.strictObject({
    /** As the stories write it. */
    name: line,
    /** Other words that mean the same account, for example "Worlds" for IF3. */
    also: z.array(line).default([]),
    handle: z.string().regex(/^[\w.]{1,30}$/, 'the username only, without @'),
    /** What an athlete is known for. Never add anyone under 18. Leave out for organizations and shows. */
    person: line.optional(),
    /** The page that shows this is the right account. */
    proof: z.url({ protocol: /^https$/ }),
    checkedOn: z.iso.date(),
  }),
);
export type Account = z.infer<typeof accounts>[number];

export function parseAccounts(raw: unknown): Account[] {
  const list = accounts.parse(raw), seen = new Set<string>();
  for (const word of list.flatMap((a) => [a.name, ...a.also, `@${a.handle}`])) {
    if (seen.has(word.toLowerCase())) throw new Error(`data/instagram.json: ${word} is listed twice`);
    seen.add(word.toLowerCase());
  }
  return list;
}

type Federation = { id: string; country: string; shortName?: string; social?: { url: string }[] };
export type Tagged = { title: string; summary: string; body?: string; category?: string; country?: string; federation?: string; organization?: string; sourceName: string; media?: { kind: string } };

/** Instagram takes 20 accounts and, since December 2025, five hashtags. */
const MAX_ACCOUNTS = 10, MAX_HASHTAGS = 5;
/** In these stories no athlete is tagged. Organizations still are. */
const SENSITIVE = /doping|suspen|\bban(?:s|ned)?\b|\bdie[sd]?\b|\bdeath|injur|accus|abuse/i;

const has = (text: string, name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
const handleOf = (f: Federation) => f.social?.map((s) => s.url.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})\/?$/)?.[1]).find(Boolean);

/** Athletes first, then whoever published it, the federations it is about, and IF3. */
export function accountsFor(s: Tagged, federations: Federation[], list: Account[]) {
  const ours = (text: string) => text.replaceAll('IF3 Global News', '');
  const headline = ours(`${s.title}. ${s.summary}`), by = ours(`${s.sourceName}. ${s.organization ?? ''}`), all = `${headline} ${ours(s.body ?? '')}`;
  const people = SENSITIVE.test(all) ? [] : list.filter((a) => a.person && has(all, a.name)).sort((a, b) => all.indexOf(a.name) - all.indexOf(b.name));
  const others = list.filter((a) => !a.person && [a.name, ...a.also].some((n) => has(`${headline} ${by}`, n)));
  // Short names of up to three letters are left to the story's own federation, because several federations share them.
  const about = federations.filter((f) => f.id === s.federation || has(s.title, f.country) || ((f.shortName?.length ?? 0) > 3 && has(`${headline} ${by}`, f.shortName!)));
  const handles = [...people.map((a) => a.handle), ...others.filter((a) => has(by, a.name)).map((a) => a.handle), ...about.sort((a, b) => +(b.id === s.federation) - +(a.id === s.federation)).map(handleOf), ...others.map((a) => a.handle)];
  return [...new Set(handles.filter((h) => h !== undefined))].slice(0, MAX_ACCOUNTS);
}

const word = (text: string) => text.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

/** The sport and IF3 always, then what the story is about, most telling first. */
export function hashtagsFor(s: Tagged) {
  const text = `${s.title} ${s.summary}`;
  const tags = [
    'functionalfitness',
    'if3',
    /doping/i.test(text) && 'antidoping',
    (s.category === 'world-championships' || /\bworlds\b|world championship/i.test(text)) && 'worldchampionships',
    (s.category === 'european-championships' || /european championship/i.test(text)) && 'europeanchampionships',
    /\bmasters\b/i.test(s.title) && 'mastersathlete',
    s.media?.kind === 'podcast' && 'podcast',
    s.country && word(s.country),
    'functionalfitnessnews',
  ];
  return tags.filter((t): t is string => !!t).slice(0, MAX_HASHTAGS);
}
