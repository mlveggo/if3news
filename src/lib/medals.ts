type Medals = [gold: number, silver: number, bronze: number];
type Placing = { place: number; country: string };
export type MedalRow = [country: string, medals: Medals];

/** Gold/silver/bronze per key, best first. Shared by the build and the browser filter. */
export function tally<P extends { place: number }>(placings: P[], key: (p: P) => string): [string, Medals][] {
  const table = new Map<string, Medals>();
  for (const p of placings) {
    const row = table.get(key(p)) ?? [0, 0, 0];
    row[p.place - 1]++;
    table.set(key(p), row);
  }
  return [...table].sort(([a, x], [b, y]) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || a.localeCompare(b));
}

export const medalTable = (podiums: Placing[][]): MedalRow[] => tally(podiums.flat(), (p) => p.country);
