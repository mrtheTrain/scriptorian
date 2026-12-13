/**
 * Spreadsheets for the People & places network. Both are built from the network on screen: the
 * names shown (the slider's choice of the most-named, within the scope) and the verses they share.
 */
import type { Csv } from "./export";

/** A name shown in the network. `entry` says what the entry covers: "All volumes", or the one
 *  volume a namesake was split into (Jacob in the Old Testament, Jacob in the Book of Mormon). */
export type PeopleRow = { id: number; label: string; kind: string; entry: string; verses: number };

/** Shared verses by pair, keyed "a:b" with a < b. Each pair is counted once and is symmetric. */
export type PairWeights = Map<string, number>;

export const NO_COMPANIONS = "None among the names shown";

const pairs = (weights: PairWeights) => [...weights].map(([k, w]) => [...k.split(":").map(Number), w] as [number, number, number]);

/** Ties go alphabetically, so the same network always gives the same file. */
const byCount = <T>(count: (x: T) => number, label: (x: T) => string) => (a: T, b: T) => count(b) - count(a) || label(a).localeCompare(label(b));

/** One row per name: how many verses in the scope name it, and the five names it most often shares a verse with. */
export function peopleCsv(rows: PeopleRow[], weights: PairWeights, scope: string): Csv {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const companions = new Map<number, [PeopleRow, number][]>();
  for (const [a, b, w] of pairs(weights)) {
    const ra = byId.get(a), rb = byId.get(b);
    if (!ra || !rb) continue;
    companions.set(a, [...(companions.get(a) ?? []), [rb, w]]);
    companions.set(b, [...(companions.get(b) ?? []), [ra, w]]);
  }
  const order = byCount<PeopleRow>((r) => r.verses, (r) => r.label);
  return {
    header: [
      "Name",
      "Kind",
      "Entry covers",
      "Scope",
      "Verses naming them in scope",
      `Most often in the same verse, among the ${rows.length} names shown (verses together)`,
    ],
    rows: [...rows].sort(order).map((r) => {
      const top = (companions.get(r.id) ?? [])
        .sort(byCount(([, w]) => w, ([c]) => c.label))
        .slice(0, 5)
        .map(([c, w]) => `${c.label} (${w})`)
        .join("; ");
      return [r.label, r.kind, r.entry, scope, r.verses, top || NO_COMPANIONS];
    }),
  };
}

/** One row per pair of names that share a verse: every pair, not just each name's top five. */
export function pairsCsv(rows: PeopleRow[], weights: PairWeights, scope: string): Csv {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const first = byCount<PeopleRow>((r) => r.verses, (r) => r.label);
  const list = pairs(weights)
    .map(([a, b, w]) => [byId.get(a), byId.get(b), w] as const)
    .filter((p): p is readonly [PeopleRow, PeopleRow, number] => !!p[0] && !!p[1])
    .map(([a, b, w]): [PeopleRow, PeopleRow, number] => (first(a, b) <= 0 ? [a, b, w] : [b, a, w]))
    .sort((x, y) => y[2] - x[2] || x[0].label.localeCompare(y[0].label) || x[1].label.localeCompare(y[1].label));
  return {
    header: ["Name A", "Kind A", "Name B", "Kind B", "Verses with both", "Scope"],
    rows: list.map(([a, b, w]) => [a.label, a.kind, b.label, b.kind, w, scope]),
  };
}
