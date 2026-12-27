type Placing = { place: number; country: string };
export type MedalRow = [country: string, medals: [number, number, number]];

/** Gold/silver/bronze per country, best first. Shared by the build and the browser filter. */
export function medalTable(podiums: Placing[][]): MedalRow[] {
  const table = new Map<string, [number, number, number]>();
  for (const { place, country } of podiums.flat()) {
    const row = table.get(country) ?? [0, 0, 0];
    row[place - 1]++;
    table.set(country, row);
  }
  return [...table].sort(([a, x], [b, y]) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || a.localeCompare(b));
}
