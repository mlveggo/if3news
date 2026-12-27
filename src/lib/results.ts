// The results page: what can be filtered, how podiums are grouped, and what the two
// tables count. The build and the browser both use this, so they cannot disagree.
import { athleteTable, medalTable } from './medals.ts';

export type Result = {
  id: string; competition: string; level: string; year: number; country: string;
  division: string; ageCategory: string; gender?: string;
  podium: { place: number; name: string; country: string }[];
};
export const KEYS = ['competition', 'year', 'age', 'event', 'country'] as const;
export type Key = (typeof KEYS)[number];
export type Want = Partial<Record<Key, string>>;

/** Women, Men, Team and so on: one filter instead of separate ones for division and gender. */
const eventOf = (r: Result) => (r.division === 'Individual' ? (r.gender ?? r.division) : r.division);
/** "Masters 30-34" also answers to "Masters". */
const ageGroup = (age: string) => age.split(' ')[0];
export const label = (r: Result) => `${r.ageCategory} ${eventOf(r).toLowerCase()}`;

/** Every filter value a podium answers to. The country is that of the people on the podium, not the host. */
export const valuesOf = (r: Result): Record<Key, string[]> => ({
  competition: [r.competition],
  year: [String(r.year)],
  age: [...new Set([ageGroup(r.ageCategory), r.ageCategory])],
  event: [eventOf(r)],
  country: [...new Set(r.podium.map((p) => p.country))],
});
export const matches = (r: Result, want: Want) => {
  const has = valuesOf(r);
  return KEYS.every((k) => !want[k] || has[k].includes(want[k]));
};
/** How many podiums each choice in one filter would leave, given the other filters. */
export function counts(results: Result[], want: Want, key: Key): Map<string, number> {
  const n = new Map<string, number>();
  for (const r of results) if (matches(r, { ...want, [key]: '' })) for (const v of valuesOf(r)[key]) n.set(v, (n.get(v) ?? 0) + 1);
  return n;
}

const place = (list: string[], x: string) => (list.indexOf(x) + list.length + 1) % (list.length + 1); // unknown values last
const AGES = ['Senior', 'Junior', 'Masters'], EVENTS = ['Women', 'Men'], LEVELS = ['world', 'european', 'sanctioned', 'national'];
const byAge = (a: string, b: string) => place(AGES, ageGroup(a)) - place(AGES, ageGroup(b)) || a.localeCompare(b, 'en', { numeric: true });
const byEvent = (a: string, b: string) => place(EVENTS, a) - place(EVENTS, b) || a.localeCompare(b);

export function options(results: Result[], key: Key): string[] {
  const all = [...new Set(results.flatMap((r) => valuesOf(r)[key]))];
  return all.sort(key === 'year' ? (a, b) => +b - +a : key === 'age' ? byAge : key === 'event' ? byEvent : (a, b) => a.localeCompare(b));
}

/** One group per championship and year: newest first, seniors before age groups, nationals last. */
export function groups<T extends Result>(results: T[]): T[][] {
  const senior = (g: T[]) => (g.some((r) => ageGroup(r.ageCategory) === 'Senior') ? 0 : 1);
  return [...Map.groupBy(results, (r) => `${r.year} ${r.competition}`).values()]
    .map((g) => g.sort((a, b) => byAge(a.ageCategory, b.ageCategory) || byEvent(eventOf(a), eventOf(b))))
    .sort(([a, ...x], [b, ...y]) => b.year - a.year || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || senior([a, ...x]) - senior([b, ...y]) || a.competition.localeCompare(b.competition));
}

/**
 * Both tables for a selection. National championships never count for countries, because we
 * only have a few nations. Athletes' national medals are counted only when nothing else is
 * selected, so a national medal is never added to a world medal.
 */
export function rankings(selection: Result[], country?: string) {
  const international = selection.filter((r) => r.level !== 'national');
  const national = selection.length > 0 && international.length === 0;
  const mine = <T extends { country: string }>(rows: T[]) => (country ? rows.filter((r) => r.country === country) : rows);
  return {
    national,
    countries: mine(medalTable(international.map((r) => r.podium)).map(([name, medals]) => ({ name, country: name, medals }))),
    athletes: mine(athleteTable((national ? selection : international).filter((r) => r.division === 'Individual')))
      .map((a) => ({ ...a, note: `${a.country}, ${a.years.join(', ')}` })),
  };
}
