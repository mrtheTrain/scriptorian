/**
 * Hymns from public-domain hymnals, with candidate links to the verses each one quotes or draws on,
 * as static JSON in public/hymns/ written by scripts/build-hymns.mjs. Shapes must match that script.
 */

export type HymnBook = {
  id: string;
  title: string;
  year: number;
  edition: string;
  publisher: string;
  tradition: string;
  /** The scan the text was read from (Internet Archive). */
  scan: string;
};

/** [id, title (first line), book id, number in the book, author or "", other title or ""] */
export type HymnRow = [string, string, string, number, string, string];

export type HymnIndex = { books: HymnBook[]; hymns: HymnRow[] };

export type Stanza = { n?: number; cho?: true; l: string[] };

export type Hymn = {
  id: string;
  b: string;
  n: number;
  t: string;
  a?: string;
  m?: string;
  s: Stanza[];
  /** Quotations: [verse id, stanza index, the shared words] */
  q: [number, number, string][];
  /** Allusions: [verse id, stanza index, score 0-1] (rare words shared with the verse) */
  al: [number, number, number][];
  /** Close in meaning to the whole hymn: [verse id, score 0-1] */
  sim: [number, number][];
};

/** How a hymn is linked to a verse: 0 quotes it, 1 echoes its words, 2 is close in meaning. */
export type LinkKind = 0 | 1 | 2;
export const LINK_LABEL: Record<LinkKind, string> = { 0: "quotes", 1: "echoes", 2: "close in meaning" };

function getJson<T>(url: string): Promise<T> {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
    return r.json() as Promise<T>;
  });
}

let indexPromise: Promise<HymnIndex> | undefined;
export function loadHymnIndex(): Promise<HymnIndex> {
  indexPromise ??= getJson<HymnIndex>("/hymns/index.json");
  indexPromise.catch(() => (indexPromise = undefined));
  return indexPromise;
}

/** "lds-244" -> { book: "lds", n: 244 } (null for anything else). */
export function parseHymnId(id: string): { book: string; n: number } | null {
  const m = id.match(/^([a-z]+)-(\d{1,4})$/);
  return m ? { book: m[1], n: Number(m[2]) } : null;
}

export async function loadHymn(id: string): Promise<Hymn | null> {
  const p = parseHymnId(id);
  if (!p) return null;
  const index = await loadHymnIndex();
  if (!index.hymns.some((h) => h[0] === id)) return null;
  return getJson<Hymn>(`/hymns/${p.book}/${p.n}.json`);
}

/** verse id -> [hymn position in the index, strongest link kind][] */
export type HymnVerseMap = Record<string, [number, LinkKind][]>;

let versesPromise: Promise<HymnVerseMap> | undefined;
export function loadHymnVerseMap(): Promise<HymnVerseMap> {
  versesPromise ??= getJson<HymnVerseMap>("/hymns/verses.json");
  versesPromise.catch(() => (versesPromise = undefined));
  return versesPromise;
}

/** Hymns linked to one verse (by verse id), strongest link first. */
export async function hymnsForVerse(verseId: number): Promise<{ row: HymnRow; kind: LinkKind; book: string }[]> {
  const [map, index] = await Promise.all([loadHymnVerseMap(), loadHymnIndex()]);
  return (map[String(verseId)] ?? [])
    .map(([hi, kind]) => ({ row: index.hymns[hi], kind, book: index.books.find((b) => b.id === index.hymns[hi]?.[2])?.title ?? "" }))
    .filter((x) => x.row)
    .sort((a, b) => a.kind - b.kind);
}

/** Search the list by title, other title, author or number ("244"). Words may come in any order. */
export function filterHymns(rows: HymnRow[], query: string, book?: string): HymnRow[] {
  const q = query.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
  const words = q.split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (book && r[2] !== book) return false;
    if (!words.length) return true;
    const hay = `${r[1]} ${r[5]} ${r[4]} ${r[3]}`.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    return words.every((w) => (/^\d+$/.test(w) ? String(r[3]) === w : hay.includes(w)));
  });
}

/** One hymnal's words beside the scriptures' (public/hymns/words.json). Theme rates are uses per 10,000 words. */
export type HymnWords = {
  scripture: { words: number; themes: Record<string, number>; volumes: Record<string, { words: number; themes: Record<string, number> }> };
  /** By hymnal id. favorites: [word, uses in the hymnal, uses in the scriptures, G²], most distinctive first. */
  books: Record<string, { hymns: number; words: number; themes: Record<string, number>; favorites: [string, number, number, number][] }>;
};
let wordsPromise: Promise<HymnWords> | undefined;
export function loadHymnWords(): Promise<HymnWords> {
  wordsPromise ??= getJson<HymnWords>("/hymns/words.json");
  wordsPromise.catch(() => (wordsPromise = undefined));
  return wordsPromise;
}

export type HymnScripture = {
  /** Hymns in each hymnal. */
  totals: Record<string, number>;
  /** Per book of scripture (layout index): how many hymns of each hymnal link to it, most first; `ids` are those hymns. */
  books: { book: number; hymns: Record<string, number>; all: number; ids: number[] }[];
  /** Verses linked to the most hymns: [verse id, hymn positions]. */
  verses: [number, number[]][];
  /** Hymns linked to the most verses: [hymn position, verse count]. */
  hymns: [number, number][];
};

/**
 * Tallies the hymn links by book of scripture, verse and hymn. `kind` is the weakest link counted
 * (0 quotes only, 1 quotes and echoes, 2 also close in meaning); `hymnal` limits it to one book;
 * `bookOf` maps a verse id to its book's layout index, and `scope` (a layout index) limits the verse
 * and hymn lists to one book of scripture.
 */
export function tallyHymnScripture(
  index: HymnIndex,
  map: HymnVerseMap,
  bookOf: (verseId: number) => number,
  { kind, hymnal, scope }: { kind: LinkKind; hymnal?: string; scope?: number },
): HymnScripture {
  const totals: Record<string, number> = {};
  for (const h of index.hymns) if (!hymnal || h[2] === hymnal) totals[h[2]] = (totals[h[2]] ?? 0) + 1;
  const byBook = new Map<number, Map<string, Set<number>>>();
  const verses: [number, number[]][] = [];
  const perHymn = new Map<number, number>();
  for (const [key, links] of Object.entries(map)) {
    const v = Number(key);
    const b = bookOf(v);
    const hs = links.filter(([hi, k]) => k <= kind && index.hymns[hi] && (!hymnal || index.hymns[hi][2] === hymnal)).map(([hi]) => hi);
    if (!hs.length) continue;
    const books = byBook.get(b) ?? new Map<string, Set<number>>();
    byBook.set(b, books);
    for (const hi of hs) {
      const id = index.hymns[hi][2];
      const set = books.get(id) ?? new Set<number>();
      set.add(hi);
      books.set(id, set);
    }
    if (scope !== undefined && b !== scope) continue;
    verses.push([v, hs]);
    for (const hi of hs) perHymn.set(hi, (perHymn.get(hi) ?? 0) + 1);
  }
  const books = [...byBook].map(([book, m]) => {
    const hymns = Object.fromEntries([...m].map(([id, set]) => [id, set.size]));
    const ids = [...new Set([...m.values()].flatMap((s) => [...s]))];
    return { book, hymns, all: ids.length, ids };
  });
  books.sort((a, b) => b.all - a.all || a.book - b.book);
  verses.sort((a, b) => b[1].length - a[1].length || a[0] - b[0]);
  const hymns = [...perHymn].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return { totals, books, verses, hymns };
}
