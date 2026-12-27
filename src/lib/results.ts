// Filters and rankings for the results page. The build and the browser both use
// this file, so the page looks the same before and after its script has run.
import { tally } from './medals.ts';

export interface Placing { place: number; name: string; country: string }
interface Result { year: number; competition: string; level: string; division: string; ageCategory: string; gender?: string; podium: Placing[] }
export type Level = 'world' | 'continental' | 'national';
/** One podium, with only what the filters need. */
export interface Row { year: string; competition: string; event: string; age: string; level: Level; team: boolean; podium: Placing[] }

export const KEYS = ['year', 'event', 'competition', 'country', 'age', 'athlete'] as const;
export type Key = (typeof KEYS)[number];
export type Want = Partial<Record<Key, string>>;

/** A results page elsewhere that we may link to but not copy, or have not copied. `only` is set when it holds just women, just men or just teams. */
export interface Board { year: number; competition: string; level: string; country?: string; groups: string[]; only?: string; part?: string; on: string; url: string }

/** "Women", "Men" or "Mixed team": one choice instead of separate division and gender filters. */
export const toRow = (r: Result): Row => ({
  year: String(r.year), competition: r.competition, age: r.ageCategory, podium: r.podium,
  event: r.division === 'Individual' ? r.gender ?? 'Open' : [r.gender, r.division.toLowerCase()].filter(Boolean).join(' ').replace(/^./, (c) => c.toUpperCase()),
  level: r.level === 'world' || r.level === 'national' ? r.level : 'continental', team: r.division !== 'Individual',
});

/** "Masters 40-44" also answers to "Masters", which means every Masters age group. */
const ageGroup = (age: string) => age.split(' ')[0];
export const label = (key: string, value: string) => (key !== 'age' ? value : value === 'Masters' ? 'All Masters' : value === 'Junior' ? 'All juniors' : value);

/** The placings that fit the country and the athlete asked for. */
export const hits = (row: Row, want: Want) =>
  row.podium.filter((p) => (!want.country || p.country === want.country) && (!want.athlete || p.name === want.athlete));
export const matches = (row: Row, want: Want) =>
  (['year', 'event', 'competition', 'age'] as const).every((k) => !want[k] || values(row, k).includes(want[k])) && hits(row, want).length > 0;

/** A linked page holds every class unless `only` says otherwise. "Women" and "Men" are individual events, all others are teams or pairs. */
export const boardMatches = (b: Board, want: Want) =>
  !want.athlete && (!want.year || String(b.year) === want.year) && (!want.competition || b.competition === want.competition)
  && (!want.country || b.country === want.country) && (!want.age || b.groups.includes(ageGroup(want.age)))
  && (!want.event || !b.only || b.only === (/^(Women|Men)$/.test(want.event) ? want.event : 'Team'));
const boardValue = (b: Board, key: Key) => (key === 'year' ? String(b.year) : key === 'competition' ? b.competition : key === 'country' ? b.country : undefined);

const values = (row: Row, key: Key, want: Want = {}) =>
  key === 'country' ? hits(row, want).map((p) => p.country) : key === 'athlete' ? hits(row, want).map((p) => p.name) : key === 'age' ? [ageGroup(row.age), row.age] : [row[key]];

const place = (list: string[], v: string) => { const i = list.findIndex((x) => v.startsWith(x)); return i < 0 ? list.length : i; };
const compare: Partial<Record<Key, (a: string, b: string) => number>> = {
  year: (a, b) => +b - +a,
  event: (a, b) => place(['Women', 'Men'], a) - place(['Women', 'Men'], b) || a.localeCompare(b),
  age: (a, b) => place(['Senior', 'Junior', 'Masters'], a) - place(['Senior', 'Junior', 'Masters'], b) || a.localeCompare(b, 'en', { numeric: true }),
};
export const byEvent = (a: Row, b: Row) => compare.age!(a.age, b.age) || compare.event!(a.event, b.event);

/** What can still be chosen in one filter, given the others, with the number of results each choice shows. 0 means links only.
 * The choice already made always stays in the list, so a filter in use can never vanish from its menu. */
export function options(rows: Row[], want: Want, key: Key, boards: Board[] = []): [value: string, count: number][] {
  const others = { ...want, [key]: undefined }, counts = new Map<string, number>();
  for (const row of rows) if (matches(row, others)) for (const v of new Set(values(row, key, others))) counts.set(v, (counts.get(v) ?? 0) + 1);
  for (const b of boards) { const v = boardValue(b, key); if (v && !counts.has(v) && boardMatches(b, others)) counts.set(v, 0); }
  const own = want[key];
  if (own && !counts.has(own)) counts.set(own, 0);
  return [...counts].sort(([a], [b]) => (compare[key] ?? ((x, y) => x.localeCompare(y)))(a, b));
}

/** Filters to and from the address. Values we do not have are dropped. */
export const query = (want: Want) => {
  const q = new URLSearchParams(KEYS.flatMap((k) => (want[k] ? [[k, want[k]]] : []))).toString();
  return q && `?${q}`;
};
export function readWant(search: string, rows: Row[], boards: Board[] = []): Want {
  const q = new URLSearchParams(search), want: Want = {};
  for (const k of KEYS) {
    const v = q.get(k);
    if (v && (rows.some((r) => values(r, k).includes(v)) || boards.some((b) => boardValue(b, k) === v))) want[k] = v;
  }
  return want;
}

/** IF3 has two athlete profiles for each of these, and no source says they are one person. So each medal keeps its own row. */
export const APART = ['Hege Nyquist, Norway', 'Mikhail Orlov, Russia'];

export interface Ranked { rank: number; name: string; country?: string; year?: string; medals: [number, number, number] }
const ranked = (table: [string, Ranked['medals']][]): Ranked[] => {
  let rank = 0, last = '';
  return table.map(([key, medals], i) => {
    if (String(medals) !== last) { rank = i + 1; last = String(medals); }
    const [name, country, year] = key.split('\n');
    return { rank, name, country, year, medals };
  });
};

/**
 * Medals by country and by athlete for the podiums that match.
 * - One level counts at a time: World Championships if any match, then continental ones, then national ones.
 *   We have few continental results, so mixing them in would favour the countries that took part in those.
 * - National championships never count for a country: they would only show whose nationals we have.
 * - A team medal counts once for the country. The sources name the team, not its athletes.
 * - Medals are added together only for the same name and the same country, never for look-alikes.
 */
export function rankings(rows: Row[], want: Want) {
  const shown = rows.filter((r) => matches(r, want));
  const level = (['world', 'continental', 'national'] as const).find((l) => shown.some((r) => r.level === l));
  const counted = shown.filter((r) => r.level === level);
  const placings = (list: Row[]) => list.flatMap((r) => hits(r, want).map((p) => ({ ...p, year: r.year })));
  return {
    podiums: shown.length, level, counted: counted.length,
    countries: level === 'national' ? [] : ranked(tally(placings(counted), (p) => p.country)),
    athletes: ranked(tally(placings(counted.filter((r) => !r.team)), (p) => `${p.name}\n${p.country}${APART.includes(`${p.name}, ${p.country}`) ? `\n${p.year}` : ''}`)),
  };
}

/** What the tables counted, in words. Used by the build and the browser. */
export function notes({ podiums, level, counted, athletes }: ReturnType<typeof rankings>) {
  const kind = level === 'world' ? 'World Championship' : level, n = `${counted} ${kind} ${counted === 1 ? 'result' : 'results'}`;
  const rest = podiums === counted ? '' : level === 'world' ? ' Continental and national championships are left out.' : ' National championships are left out.';
  return {
    countries: !level ? 'No results match.' : level === 'national' ? 'Only national championships match, and they do not count for countries.' : `Counts ${n}.${rest}`,
    athletes: !level ? 'No results match.' : !athletes.length ? `The ${kind} results that match are for teams, and the sources name the team, not the athletes.${rest}` : `Counts ${n}. Team medals are left out, because the sources name the team, not the athletes.${level === 'national' ? ' Some sources name the winners only.' : ''}`,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Table rows. With `want`, each name links to its podiums on top of the filters already set. */
export const rankRows = (list: Ranked[], want?: Want) => list.map((r) => {
  const link = want && query({ ...want, ...(r.country ? { athlete: r.name, country: r.country } : { country: r.name }), ...(r.year && { year: r.year }) });
  const name = link ? `<a href="${esc(link)}">${esc(r.name)}</a>` : esc(r.name);
  return `<tr><td>${r.rank}</td><th scope="row">${name}${r.country ? `<span class="small">${esc(r.country)}${r.year ? `, ${r.year}` : ''}</span>` : ''}</th>${r.medals.map((n) => `<td${n ? '' : ' class="nil"'}>${n}</td>`).join('')}<td>${r.medals[0] + r.medals[1] + r.medals[2]}</td></tr>`;
}).join('');
