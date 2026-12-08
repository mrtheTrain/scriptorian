/**
 * Name entries built from our own data: the people, places and peoples found in the scripture
 * text (public/insights/names.json, from scripts/insights/names.mjs) with the verses each is in and
 * the family links the text states ("son of", "begat"). Everything here is derived from the text;
 * nothing is copied from a study aid.
 */
import type { NameKind, NamesData } from "./insights";
import type { VerseIndex } from "./stats";

/** "Nephi (son of Lehi)" -> "Nephi", "Captain Moroni" -> "Moroni", "King Benjamin" -> "Benjamin". */
export const baseName = (label: string) => label.replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "");

/** Link to a name's page; `volume` tells apart entries that share a label (Jacob in the OT and the Book of Mormon). */
export const namePath = (label: string, volume?: string) => `/names/${encodeURIComponent(label)}${volume && volume !== "all" ? `?v=${volume}` : ""}`;

const shared = new WeakMap<NamesData, Set<string>>();
/** Link to a node's page, with its volume only when another node has the same label. */
export function nodePath(data: NamesData, i: number): string {
  let set = shared.get(data);
  if (!set) {
    const seen = new Set<string>();
    set = new Set();
    for (const n of data.nodes) (seen.has(n[0]) ? set : seen).add(n[0]);
    shared.set(data, set);
  }
  const [label, , volume] = data.nodes[i];
  return namePath(label, set.has(label) ? volume : undefined);
}

export const KIND_LABEL: Record<NameKind, string> = { person: "Person", place: "Place", people: "People or nation" };

/**
 * Index of the node with this label (in this volume, when given), or else the most mentioned node
 * with that label or base name.
 */
export function findName(data: NamesData, label: string, volume?: string | null): number | null {
  const byLabel = data.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n[0] === label);
  const inVolume = byLabel.find(({ n }) => n[2] === volume);
  if (inVolume) return inVolume.i;
  if (byLabel.length) return byLabel.sort((a, b) => b.n[3].length - a.n[3].length)[0].i;
  const lower = label.toLowerCase();
  let best: number | null = null;
  data.nodes.forEach((n, i) => {
    if (baseName(n[0]).toLowerCase() === lower && (best === null || n[3].length > data.nodes[best][3].length)) best = i;
  });
  return best;
}

/**
 * The name a word in a verse refers to: the node with that base name whose verses include this
 * one, so namesakes resolve to the right person ("Nephi" in 1 Nephi 3 is the son of Lehi,
 * in 3 Nephi 11 the disciple). A possessive is read as the name ("Lehi's").
 */
export function nameAtVerse(data: NamesData, word: string, verseId: number): number | null {
  const w = word.replace(/['’]s$/, "");
  if (!/^[A-Z]/.test(w)) return null;
  const lower = w.toLowerCase();
  let found: number | null = null;
  data.nodes.forEach((n, i) => {
    if (found !== null) return;
    const base = baseName(n[0]);
    if ((base.toLowerCase() === lower || n[0].toLowerCase() === lower) && n[3].includes(verseId)) found = i;
  });
  return found;
}

/** Other entries sharing this one's base name (other Nephis, other places called Lehi). */
export function namesakes(data: NamesData, i: number): number[] {
  const base = baseName(data.nodes[i][0]).toLowerCase();
  return data.nodes.map((_, k) => k).filter((k) => k !== i && baseName(data.nodes[k][0]).toLowerCase() === base);
}

export type Relative = { node: number; verse: number };
export type NameFacts = {
  parents: Relative[];
  children: Relative[];
  /** Children of the same parent, with the verse naming them as such. */
  siblings: Relative[];
  /** Names sharing the most verses with this one: [node, verses together]. */
  companions: [number, number][];
  /** Mentions by book: [book index in the layout, verses]. */
  byBook: [number, number][];
  /** Whether the name appears in the Old or New Testament (so a Bible dictionary may describe it). */
  inBible: boolean;
};

/** Facts about one name, from the verses and family links alone. */
export function nameFacts(data: NamesData, index: VerseIndex, i: number): NameFacts {
  const parents: Relative[] = [], children: Relative[] = [];
  for (const [c, p, v] of data.family) {
    if (c === i) parents.push({ node: p, verse: v });
    if (p === i) children.push({ node: c, verse: v });
  }
  const siblings: Relative[] = [];
  const seen = new Set([i]);
  for (const par of parents)
    for (const [c, p, v] of data.family)
      if (p === par.node && !seen.has(c)) {
        seen.add(c);
        siblings.push({ node: c, verse: v });
      }

  const mine = new Set(data.nodes[i][3]);
  const together = new Map<number, number>();
  data.nodes.forEach((n, k) => {
    if (k === i) return;
    let shared = 0;
    for (const v of n[3]) if (mine.has(v)) shared++;
    if (shared) together.set(k, shared);
  });
  const companions = [...together].sort((a, b) => b[1] - a[1] || data.nodes[b[0]][3].length - data.nodes[a[0]][3].length).slice(0, 12);

  const books = index.layout.books;
  const counts = new Map<number, number>();
  let b = 0;
  for (const v of [...data.nodes[i][3]].sort((x, y) => x - y)) {
    while (b + 1 < books.length && index.bookStart(b + 1) <= v) b++;
    counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  const byBook = [...counts].sort((x, y) => x[0] - y[0]);
  const inBible = byBook.some(([bk]) => books[bk].v === "ot" || books[bk].v === "nt");
  return { parents, children, siblings, companions, byBook, inBible };
}
