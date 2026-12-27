type Medals = [gold: number, silver: number, bronze: number];
type Placing = { place: number; country: string };
type Named = { id: string; year: number; podium: (Placing & { name: string })[] };
export type MedalRow = [country: string, medals: Medals];
export type AthleteRow = { name: string; country: string; years: number[]; medals: Medals };

const best = (x: Medals, y: Medals) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2];

/** Gold/silver/bronze per country, best first. Shared by the build and the browser filter. */
export function medalTable(podiums: Placing[][]): MedalRow[] {
  const table = new Map<string, Medals>();
  for (const { place, country } of podiums.flat()) {
    const row = table.get(country) ?? [0, 0, 0];
    row[place - 1]++;
    table.set(country, row);
  }
  return [...table].sort(([a, x], [b, y]) => best(x, y) || a.localeCompare(b));
}

// Who is who. Two placings belong to one athlete only if name and country are spelled the same.
// The exceptions come from the athlete profiles on IF3's platform, https://if3.thesport.fit/ranking/athlete/…
/** One IF3 profile holds both spellings (1e276d7f-4c2d-43e4-b997-ddeb367fb499). */
const SAME: Record<string, string> = { 'Johanna Goransson, Sweden': 'Johanna Göransson' };
/** IF3 has two profiles with this name and country, so every podium keeps its own row. */
export const APART = ['Hege Nyquist, Norway', 'Mikhail Orlov, Russia'];

/** Medals per athlete, best first. Leave team podiums out: they name a country, not people. */
export function athleteTable(results: Named[]): AthleteRow[] {
  const table = new Map<string, AthleteRow>();
  for (const { id, year, podium } of results) {
    for (const { place, name: published, country } of podium) {
      const name = SAME[`${published}, ${country}`] ?? published, who = `${name}, ${country}`;
      const key = APART.includes(who) ? `${who}, ${id}` : who;
      const row = table.get(key) ?? { name, country, years: [], medals: [0, 0, 0] };
      row.medals[place - 1]++;
      if (!row.years.includes(year)) row.years.push(year);
      table.set(key, row);
    }
  }
  for (const row of table.values()) row.years.sort((a, b) => a - b);
  return [...table.values()].sort((a, b) => best(a.medals, b.medals) || a.name.localeCompare(b.name) || a.years[0] - b.years[0]);
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Table rows as HTML, so the build and the browser draw them the same way. Equal medals share a rank. */
export function medalRows(rows: { name: string; note?: string; medals: Medals }[]): string {
  let rank = 0;
  return rows.map(({ name, note, medals }, i) => {
    if (!i || best(rows[i - 1].medals, medals)) rank = i + 1;
    const cells = [...medals, medals[0] + medals[1] + medals[2]].map((n) => `<td${n ? '' : ' class="zero"'}>${n}</td>`).join('');
    return `<tr><td>${rank}</td><th scope="row">${esc(name)}${note ? ` <span>${esc(note)}</span>` : ''}</th>${cells}</tr>`;
  }).join('');
}
