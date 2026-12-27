/** Club and member numbers. Pure functions, shared by the pages and the tests. */
export interface Figure {
  count: number;
  precision: 'exact' | 'about' | 'more-than';
  /** The year or day the figure refers to. Left out when the source gives none. */
  asOf?: string;
  /** True when we counted the federation's own list ourselves. */
  counted: boolean;
  /** Set when the figure covers more than functional fitness. It is then shown but never added up. */
  covers?: string;
  says: string;
  note?: string;
  source: { name: string; url: string; checkedOn: Date };
}
export const KINDS = [
  { id: 'clubs', label: 'Clubs', one: 'club', many: 'clubs', about: 'Clubs and gyms that belong to the federation.' },
  { id: 'members', label: 'Club members', one: 'club member', many: 'club members', about: 'People counted through the member clubs.' },
  { id: 'individuals', label: 'Individual members', one: 'individual member', many: 'individual members', about: 'People who are members of the federation themselves.' },
] as const;
export type Kind = (typeof KINDS)[number]['id'];
export type Numbers = Partial<Record<Kind, Figure>>;
type Fed = { data: { country: string; numbers?: Numbers } };

const grouped = (n: number) => n.toLocaleString('en-GB');
const WORDS = { exact: '', about: 'about ', 'more-than': 'more than ' };
export const amount = (f: Pick<Figure, 'count' | 'precision'>) => WORDS[f.precision] + grouped(f.count);
/** "50 clubs", "more than 40 clubs", "89 clubs (weightlifting, kettlebell and functional fitness)" */
export function phrase(kind: Kind, f: Figure) {
  const k = KINDS.find((x) => x.id === kind)!;
  return `${amount(f)} ${f.count === 1 ? k.one : k.many}${f.covers ? ` (${f.covers})` : ''}`;
}
/** A bare year is the source's own. Without one we say what we did that year: "Counted 2026", "Checked 2026". */
export const yearLabel = (f: Figure) => f.asOf?.slice(0, 4) ?? `${f.counted ? 'Counted' : 'Checked'} ${f.source.checkedOn.getUTCFullYear()}`;
/** "2025" or a day that exists, such as "2025-02-28" */
export const isYearOrDay = (s: string) => /^\d{4}$/.test(s) || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s));

/**
 * Adds up one kind of number. Clubs, club members and individual members are never mixed,
 * figures that cover other sports are left out, and a country counts once: with more than one
 * federation we take the largest figure, because the same people can be in both.
 */
export function total(feds: Fed[], kind: Kind) {
  const perCountry = new Map<string, Figure>();
  for (const { data } of feds) {
    const f = data.numbers?.[kind];
    if (f && !f.covers && f.count > (perCountry.get(data.country)?.count ?? 0)) perCountry.set(data.country, f);
  }
  const used = [...perCountry.values()];
  return {
    count: used.reduce((sum, f) => sum + f.count, 0),
    precision: used.every((f) => f.precision === 'exact') ? 'exact' as const : 'about' as const,
    from: used.length,
  };
}
export const withNumbers = <T extends Fed>(feds: T[]) => feds.filter((f) => KINDS.some((k) => f.data.numbers?.[k.id]));

/** Sort key, biggest first: figures for functional fitness alone, then wider ones, then none. */
export const rank = (f?: Figure) => (f ? (f.covers ? 0 : 1e9) + f.count : -1);
export const bySize = <T extends Fed>(feds: T[], kind: Kind) =>
  [...feds].sort((a, b) => rank(b.data.numbers?.[kind]) - rank(a.data.numbers?.[kind]) || a.data.country.localeCompare(b.data.country));
