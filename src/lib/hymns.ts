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

let versesPromise: Promise<Record<string, [number, LinkKind][]>> | undefined;
/** Hymns linked to one verse (by verse id), strongest link first. */
export async function hymnsForVerse(verseId: number): Promise<{ row: HymnRow; kind: LinkKind; book: string }[]> {
  versesPromise ??= getJson("/hymns/verses.json");
  versesPromise.catch(() => (versesPromise = undefined));
  const [map, index] = await Promise.all([versesPromise, loadHymnIndex()]);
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
