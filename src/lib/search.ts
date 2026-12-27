export type Doc = { kind: string; title: string; text: string; more: string; url: string };

// Accents are folded so "malmo" finds "Malmö".
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Every word must match somewhere; title matches rank first. */
export function search(docs: Doc[], query: string): Doc[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return docs
    .map((d) => {
      const title = fold(d.title), all = `${title} ${fold(d.text)} ${fold(d.more)}`;
      return { d, score: words.every((w) => all.includes(w)) ? 1 + words.filter((w) => title.includes(w)).length : 0 };
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.d);
}
