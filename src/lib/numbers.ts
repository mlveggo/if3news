/** What a source counted. These are different things, so they are never added together. */
export const KINDS = {
  clubs: ['club', 'clubs'],
  members: ['member', 'members'],
  active: ['active in clubs', 'active in clubs'],
  licences: ['licence holder', 'licence holders'],
} as const;
export type Kind = keyof typeof KINDS;
export const PEOPLE: Kind[] = ['members', 'active', 'licences'];

export interface Figure {
  value: number;
  /** Used when the source itself says so. */
  qualifier?: 'about' | 'more than';
  /** The year or day the number refers to: "2024" or "2026-12-27". */
  asOf: string;
  /** True when we counted the federation's own list. */
  counted?: boolean;
}
export type Numbers = { covers?: string } & { [K in Kind]?: Figure };
interface Fed { data: { country: string; numbers?: Numbers } }

const count = (n: number) => n.toLocaleString('en-GB');
export const amount = (f: Figure) => (f.qualifier ? `${f.qualifier} ` : '') + count(f.value);
export const unit = (kind: Kind, value: number) => KINDS[kind][value === 1 ? 0 : 1];
export const phrase = (kind: Kind, f: Figure) => `${amount(f)} ${unit(kind, f.value)}`;
export const asOfText = (asOf: string) =>
  asOf.length === 4 ? asOf : new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(asOf));
export const kindsOf = (n?: Numbers) => (Object.keys(KINDS) as Kind[]).filter((k) => n?.[k]);

/**
 * The sum of the published numbers of one kind. Federations that also cover other sports
 * are left out, and a country with several federations counts once, with its largest number,
 * so nobody is counted twice.
 */
export function total(feds: Fed[], kind: Kind) {
  const perCountry = new Map<string, Figure>();
  for (const { data: { country, numbers } } of feds) {
    const f = numbers?.covers ? undefined : numbers?.[kind];
    if (f && f.value > (perCountry.get(country)?.value ?? 0)) perCountry.set(country, f);
  }
  const used = [...perCountry.values()], years = used.map((f) => f.asOf.slice(0, 4)).sort();
  const sum = used.reduce((n, f) => n + f.value, 0);
  const prefix = used.some((f) => f.qualifier === 'about') ? 'About ' : used.some((f) => f.qualifier) ? 'At least ' : '';
  return { sum, from: used.length, text: prefix + count(sum), years: [...new Set([years[0], years.at(-1)])].join('–') };
}

/** Largest first, by the first of the given kinds that a federation has. */
export function bySize<F extends Fed>(feds: F[], kinds: Kind[]) {
  return feds
    .flatMap((fed) => {
      const kind = kinds.find((k) => fed.data.numbers?.[k]);
      return kind ? [{ fed, kind, figure: fed.data.numbers![kind]! }] : [];
    })
    .sort((a, b) => b.figure.value - a.figure.value || a.fed.data.country.localeCompare(b.fed.data.country));
}
