/**
 * Name entries built from our own data: the people, places and peoples found in the scripture
 * text (public/insights/names.json, from scripts/insights/names.mjs) with the verses each is in and
 * the family links the text states ("son of", "begat"). Everything here is derived from the text;
 * nothing is copied from a study aid.
 */
import type { NameKind, NameNode, NamesData } from "./insights";
import type { VerseIndex } from "./stats";

/** "Nephi (son of Lehi)" -> "Nephi", "Captain Moroni" -> "Moroni", "Joseph Smith, Sen." -> "Joseph Smith". */
export const baseName = (label: string) => label.replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "").replace(/, (?:Jun|Sen)\.$/, "");

/**
 * The words of a name as a verse has them, without initials: "Newel K. Whitney" -> ["Newel", "Whitney"],
 * "New York" -> ["New", "York"], "Alma the Younger" -> ["Alma"], "Nephi (son of Lehi)" -> ["Nephi"].
 */
export const nameWords = (label: string) =>
  baseName(label)
    .replace(/ the (?:Elder|Younger)$/, "")
    .split(" ")
    .filter((w) => !/^[A-Z]\.$/.test(w));

/** The one word that best stands for a name on the pages about words: a person's first name, a place's last ("York"). */
export const nameWord = ([label, kind]: NameNode) => (kind === "place" ? nameWords(label).at(-1)! : nameWords(label)[0]);

/** A name as this verse writes it, to highlight: "Joseph Smith, Sen" or "Joseph Smith", or the first or last name alone. */
export function nameInText(label: string, text: string): string[] {
  const words = nameWords(label);
  if (words.length < 2) return words;
  const [first, last] = [words[0], words[words.length - 1]];
  const written = [...text.matchAll(new RegExp(`(?:\\b${first}(?: [A-Z]\\.)*|\\b[A-Z]\\. [A-Z]\\.) ${last}\\b(?:, (?:Jun|Sen)\\b)?`, "g"))].map((m) => m[0]);
  const senior = / Sen\.$/.test(label);
  const mine = written.filter((w) => senior === / Sen$/.test(w));
  if (written.length) return [...new Set(mine.length ? mine : written)].sort((a, b) => b.length - a.length);
  return [new RegExp(`\\b${first}\\b`).test(text) ? first : last];
}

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

/** Entries since told apart, by the label and volume of an old link or saved connection: the first of them opens, with the others listed on its page. */
const TOLD_APART: Record<string, string> = { "Amos@bofm": "Amos (son of Nephi)" };

/**
 * Index of the node with this label (in this volume, when given), or else the most mentioned node
 * with that label or base name.
 */
export function findName(data: NamesData, label: string, volume?: string | null): number | null {
  const byLabel = data.nodes.map((n, i) => ({ n, i })).filter(({ n }) => n[0] === label);
  const inVolume = byLabel.find(({ n }) => n[2] === volume);
  if (inVolume) return inVolume.i;
  const since = data.nodes.findIndex((n) => n[0] === TOLD_APART[`${label}@${volume}`]);
  if (since >= 0) return since;
  if (byLabel.length) return byLabel.sort((a, b) => b.n[3].length - a.n[3].length)[0].i;
  const lower = label.toLowerCase();
  let best: number | null = null;
  data.nodes.forEach((n, i) => {
    if (baseName(n[0]).toLowerCase() === lower && (best === null || n[3].length > data.nodes[best][3].length)) best = i;
  });
  if (best !== null) return best;
  // A first or last name that only one person has ("Rigdon").
  const full = fullNamesWith(data, label);
  return full.length === 1 ? full[0] : null;
}

/** Full names with this word as a first or last name ("Whitmer"), the most mentioned first. */
export function fullNamesWith(data: NamesData, word: string): number[] {
  const lower = word.toLowerCase();
  return data.nodes
    .map((_, i) => i)
    .filter((i) => {
      const words = nameWords(data.nodes[i][0]);
      return words.length > 1 && words.some((w) => w.toLowerCase() === lower);
    })
    .sort((a, b) => data.nodes[b][3].length - data.nodes[a][3].length);
}

/** Capitalized words, as `scripts/insights/names.mjs` counts them. */
const NAMES = /\b([A-Z][a-z]+(?:-[A-Za-z][a-z]+)*)\b/g;

/** The verse on either side of a word. */
export type Around = { before: string; after: string };

/**
 * How a word stands in a full name here: the "Smith" of "Joseph Smith, Sen." gives "Sen", of "Emma Smith" gives "",
 * and undefined when the words beside it aren't the rest of this name.
 */
function partOf(label: string, w: string, { before, after }: Around): string | undefined {
  const words = nameWords(label);
  const [first, last] = [words[0], words[words.length - 1]];
  if (w === first) {
    const m = after.match(new RegExp(`^(?: [A-Z]\\.)* ${last}\\b(?:['’]s)?(?:, (Jun|Sen)\\.)?`));
    if (m) return m[1] ?? "";
  }
  if (w === last && new RegExp(`(?:\\b${first}(?: [A-Z]\\.)*|\\b[A-Z]\\. [A-Z]\\.) $`).test(before)) return after.match(/^, (Jun|Sen)\./)?.[1] ?? "";
  return undefined;
}

/**
 * The name a word in a verse refers to: the node with that base name whose verses include this
 * one, so namesakes resolve to the right person ("Nephi" in 1 Nephi 3 is the son of Lehi,
 * in 3 Nephi 11 the disciple). A possessive is read as the name ("Lehi's"). Either part of a full name finds
 * it ("Smith" in "Joseph Smith"); `around` says which one where a verse has several, as the lists of
 * Doctrine and Covenants 102 do, and which of a father and son who share a name ("Alma, who was the son of
 * Alma"). Null when it can't be told.
 */
export function nameAtVerse(data: NamesData, word: string, verseId: number, around?: Around): number | null {
  const w = word.replace(/['’]s$/, "");
  if (!/^[A-Z]/.test(w)) return null;
  const turn = around && data.inTurn?.find(([id, name]) => id === verseId && name === w);
  const mine = turn?.[2][[...around!.before.matchAll(NAMES)].filter((m) => m[1] === w).length];
  if (typeof mine === "number") return mine;
  const lower = w.toLowerCase();
  let whole: number | null = null;
  const parts: number[] = []; // full names with this word
  data.nodes.forEach((n, i) => {
    if (!n[3].includes(verseId)) return;
    const words = nameWords(n[0]);
    if (words.length > 1) {
      if (words.includes(w)) parts.push(i);
    } else if (whole === null && (words[0].toLowerCase() === lower || n[0].toLowerCase() === lower)) whole = i;
  });
  if (!parts.length) return whole;
  const label = (i: number) => data.nodes[i][0];
  if (!around) return whole ?? (parts.length === 1 ? parts[0] : null);

  const inside = parts.map((i) => ({ i, suffix: partOf(label(i), w, around) })).filter((p) => p.suffix !== undefined);
  if (inside.length) return (inside.find(({ i, suffix }) => (suffix === "Sen") === / Sen\.$/.test(label(i))) ?? inside[0]).i;
  if (whole !== null) return whole;
  // Standing alone: a first name ("my servant Joseph"), or a last name after its title ("Mr. Harris").
  const titled = /\b(?:Mr\.|Dr\.|Professor) $/.test(around.before);
  const alone = parts.filter((i) => data.nodes[i][1] === "person" && nameWords(label(i)).at(titled ? -1 : 0) === w && !/ Sen\.$/.test(label(i)));
  return alone.length === 1 ? alone[0] : null;
}

/** Whether a name is one the Doctrine and Covenants or the Pearl of Great Price leaves standing alone ("Oliver"), not tied to a full name. */
const standsAlone = (n: NameNode) => (n[2] === "dc" || n[2] === "pgp") && nameWords(n[0]).length === 1;

/** Other entries sharing this one's base name (other Nephis, other places called Lehi); for a "Joseph" of the latter-day volumes, every Joseph with a last name too. */
export function namesakes(data: NamesData, i: number): number[] {
  const base = baseName(data.nodes[i][0]).toLowerCase();
  const same = data.nodes.map((_, k) => k).filter((k) => k !== i && baseName(data.nodes[k][0]).toLowerCase() === base);
  return standsAlone(data.nodes[i]) ? [...same, ...fullNamesWith(data, base)] : same;
}

/** For a full name: the entries of verses that give only its first or last name, where the text doesn't say who is meant. */
export function unsettled(data: NamesData, i: number): number[] {
  const words = nameWords(data.nodes[i][0]);
  if (words.length < 2 || data.nodes[i][1] !== "person") return [];
  return data.nodes.map((_, k) => k).filter((k) => standsAlone(data.nodes[k]) && words.includes(data.nodes[k][0]));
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
