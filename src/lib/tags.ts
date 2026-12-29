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
export type Tagged = { title: string; summary: string; body?: string; category?: string; country?: string; federation?: string; organization?: string; sourceName: string; media?: { kind: string }; tagAthletes?: boolean };

/** Instagram takes 20 accounts and, since December 2025, five hashtags. */
const MAX_ACCOUNTS = 10, MAX_HASHTAGS = 5;

/** Matches whole words only, in any language's letters, so "ill" is not found in "skill" or "Néill". */
const whole = (pattern: string, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, flags);
const has = (text: string, name: string) => whole(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(text);

// In a story with any of these words no athlete is tagged. Organizations still are. One tag too few is better than
// notifying someone about a death or a ban, so words with two meanings are here too, unless ORDINARY has them.
const BODY = '(?:ankle|arm|back|bicep|collarbone|elbow|finger|foot|hamstring|hand|hip|knee|leg|neck|pec|rib|shoulder|toe|wrist)s?';
const SENSITIVE = whole([
  // Deaths
  String.raw`dead|deadly|deaths?|die[sd]?|dying|deceased|pass(?:ed|es|ing) away|passing of(?! (?:an?|the) )|(?:sudden|tragic|untimely) passing|lost (?:his|her|their) li(?:fe|ves)|fatal\p{L}*|kill(?:s|ed|ing)?|suicid\p{L}*|drown(?:s|ed|ing)?|mourn\p{L}*|gri(?:ef|ev\p{L}*)|condolences?|funerals?|obituar\p{L}*|in memoriam|rest in peace`,
  // Illness
  String.raw`ill|illness(?:es)?|sick(?:ness)?|diseases?|cancer|tumou?rs?|leuka?emia|diagnos\p{L}*|heart (?:attack|condition|disease|failure|problem|surgery)s?|cardiac|(?:had|has|suffer(?:s|ed|ing)?) a (?:\p{L}+ )?stroke|collaps\p{L}*|seizures?|sepsis|rhabdo\p{L}*|unconscious|coma|critical condition|life[- ]threatening|intensive care|in hospital|(?:admitted|flown|rushed|sent|taken) to (?:an? |the )?(?:\p{L}+ )?hospital|hospitali[sz]\p{L}*|surger(?:y|ies)|depress(?:ed|ion)|eating disorders?|anorexi\p{L}*|bulimi\p{L}*|miscarr\p{L}*`,
  // Injuries
  String.raw`(?:re|un)?injur\p{L}*|fractur\p{L}*|ruptur\p{L}*|concuss\p{L}*|sprain\p{L}*|dislocat\p{L}*|hernia\p{L}*|torn|ACL|cruciate|menisc\p{L}*|(?:broke|broken|hurt|tore) (?:his|her|their|an?|the|both) (?:\p{L}+ )?${BODY}|broken ${BODY}|${BODY} (?:operation|pain|problem)s?|(?:badly|got|seriously|was|were) hurt|wounded|paraly[sz]ed|accidents?|(?:bike|bus|car|motorcycle|plane|road|traffic) crash(?:es)?`,
  // Doping
  String.raw`(?:anti)?dop(?:ing|ed)|drugs?|steroids?|testosterone|EPO|performance[- ]enhancing|(?:forbidden|illegal|prohibited) (?:substance|method)s?|adverse (?:analytical )?findings?|(?:back|returned a|test(?:s|ed|ing)?) positive|positive (?:\p{L}+ )?(?:test|sample)s?|B[- ]sample|whereabouts|ADRV`,
  // Sanctions and disqualification
  String.raw`ban(?:s|ned|ning)?|sanction(?:s|ed)?|suspend(?:s|ed|ing)?|suspensions?|disqualif\p{L}*|DQ(?:s|ed|['’]?d)?|ineligib\p{L}*|expel(?:s|led)?|expulsions?|barred|stripped of|annul\p{L}*|reprimand\p{L}*|fined|cheat(?:ed|ing|ers?)|match[- ]fixing|misconduct|disciplinary|tribunals?|breach(?:es|ed|ing)?|violat\p{L}*`,
  // Abuse
  String.raw`abus\p{L}*|harass\p{L}*|assault(?:s|ed|ing)?|rap(?:e[sd]?|ists?)|molest\p{L}*|grooming|sexual\p{L}*|bull(?:ied|ying)|violen(?:t|tly|ce)|racis[mt]s?|discriminat\p{L}*|victims?`,
  // Crime and accusations
  String.raw`accus(?:e[sd]?|ing|ations?)|alleg(?:e[sd]?|edly|ing|ations?)|investigat\p{L}*|scandals?|complaints? against|crim(?:es?|inal\p{L}*)|police|arrest(?:s|ed)?|detained|custody|charged with|(?:fac(?:e[sd]?|ing)|criminal) charges|prison\p{L}*|jail\p{L}*|convicted|sentenced|guilty|lawsuits?|sued|legal action|(?:in|to) court|murder\p{L}*|manslaughter|stabb(?:ed|ing)|gunshots?|shot dead|robbery|theft|stolen?|fraud\p{L}*|embezzl\p{L}*|brib(?:e[sd]?|ery|ing)|corrupt\p{L}*|traffick\p{L}*|smuggl\p{L}*|(?:drink|drunk)[- ]driving`,
].join('|'));
/** "The late Al Berg", but not "the late entries". */
const LATE = whole(String.raw`[Tt]he late \p{Lu}\p{L}*`, 'u');

// The same words in another sense. They are taken out before the search.
const EVENT = '(?:competition|championship|contest|event|game|league|qualifier|season|series|throwdown|tournament)s?';
const ORDINARY = whole([
  String.raw`dead[- ](?:ball|bug|hang|heat|level|lift|stop|weight)s?|death by (?:burpee|clean|deadlift|pull-?up|snatch|squat|thruster)s?`,
  String.raw`(?:(?:decided|settled|won) (?:by|in|on)|(?:go|goes|went) (?:in)?to) (?:a )?sudden[- ]death(?! of)|sudden[- ]death (?:final|format|play-?off|round|tie-?break|workout)s?`,
  // Events are sanctioned when they are approved.
  String.raw`sanction(?:s|ed)? (?:(?:functional|fitness|international|junior|local|masters|national|official|regional|team) ){0,3}${EVENT}|${EVENT} (?:is |are )?sanctioned by`,
  String.raw`assault (?:air ?|pro ?)?(?:bike|fitness|rower|runner|treadmill)s?|suspension (?:straps?|train(?:er|ers|ing))|police (?:championship|force|game|officer|team)s?`,
  'by accident|stole the show|torn between',
].join('|'), 'giu');

/** Markdown as a reader sees it, so that "passed **away**" is found too. */
const unmarked = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>|[*_~`\\]/g, '');
// The text as written is searched as well, because a link's address can say what the story is about.
const isSensitive = (text: string) => [text, unmarked(text)].some((t) => { const rest = t.replace(/\s+/g, ' ').replace(ORDINARY, ' '); return SENSITIVE.test(rest) || LATE.test(rest); });
const handleOf = (f: Federation) => f.social?.map((s) => s.url.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})\/?$/)?.[1]).find(Boolean);

/** Athletes first, unless the story is sensitive or an editor has turned them off. Then whoever published it, the federations it is about, and IF3. */
export function accountsFor(s: Tagged, federations: Federation[], list: Account[]) {
  const ours = (text: string) => text.replaceAll('IF3 Global News', '');
  const headline = ours(`${s.title}. ${s.summary}`), by = ours(`${s.sourceName}. ${s.organization ?? ''}`), all = `${headline} ${ours(s.body ?? '')}`;
  const people = s.tagAthletes === false || isSensitive(all) ? [] : list.filter((a) => a.person && has(all, a.name)).sort((a, b) => all.indexOf(a.name) - all.indexOf(b.name));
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
