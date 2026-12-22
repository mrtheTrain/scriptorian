/**
 * Analytics data in public/stats/, written by scripts/build-stats.mjs. Shapes must match that script.
 * A verse id is the verse's position in canonical order (layout.json).
 */

export type LayoutBook = { v: string; b: string; t: string; c: number[]; words: number };
export type Layout = { total: number; books: LayoutBook[] };
export type ScopeStats = {
  words: number;
  unique: number;
  verses: number;
  chapters: number;
  books?: number;
  top: [string, number][];
  distinctive: [string, number, number][];
};
export type WordInfo = {
  /** Uses in all the scriptures. */
  n: number;
  /** Uses by book: [book index in layout, count]. */
  b: [number, number][];
  /** Collocates: [word, verses shared, logDice]. */
  c: [string, number, number][];
  /** Ids of the verses it appears in. */
  v: number[];
};
/** For each chapter, for each verse: [related verse id, similarity 0-1]. */
export type RelatedBook = [number, number][][][];
export type VerseRef = { volume: string; book: string; title: string; chapter: number; verse: number };

const cache = new Map<string, Promise<unknown>>();
function getJson<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadLayout = () => getJson<Layout>("/stats/layout.json");
export const loadCorpus = () => getJson<{ total: number; counts: Record<string, number> }>("/stats/corpus.json");
export const loadScope = (volume?: string, book?: string) =>
  getJson<ScopeStats>(`/stats/scope/${book ? `${volume}/${book}` : (volume ?? "all")}.json`);
export const loadRelated = (volume: string, book: string) => getJson<RelatedBook>(`/stats/related/${volume}/${book}.json`);
/** For each chapter, for each verse: ids of the 15 verses closest in meaning, closest first (scripts/build-similar.mjs). */
export const loadSimilar = (volume: string, book: string) => getJson<number[][][]>(`/embeddings/similar/${volume}/${book}.json`);

export async function loadWord(word: string): Promise<WordInfo | null> {
  const w = word.toLowerCase();
  const shard = await getJson<Record<string, WordInfo>>(`/stats/words/${w.slice(0, 2).padEnd(2, "_")}.json`).catch(() => ({}) as Record<string, WordInfo>);
  return shard[w] ?? null;
}

/** Maps between verse ids and references, built once from the layout. */
export class VerseIndex {
  private starts: number[] = [];
  constructor(readonly layout: Layout) {
    let id = 0;
    for (const b of layout.books) {
      this.starts.push(id);
      id += b.c.reduce((a, n) => a + n, 0);
    }
  }
  bookIndex(volume: string, book: string) {
    return this.layout.books.findIndex((b) => b.v === volume && b.b === book);
  }
  /** Id of the first verse of a book. */
  bookStart(i: number) {
    return this.starts[i];
  }
  id(volume: string, book: string, chapter: number, verse: number): number {
    const i = this.bookIndex(volume, book);
    let id = this.starts[i];
    const c = this.layout.books[i].c;
    for (let k = 0; k < chapter - 1; k++) id += c[k];
    return id + verse - 1;
  }
  ref(id: number): VerseRef {
    let lo = 0, hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= id) lo = mid;
      else hi = mid - 1;
    }
    const b = this.layout.books[lo];
    let rest = id - this.starts[lo], ch = 0;
    while (rest >= b.c[ch]) rest -= b.c[ch++];
    return { volume: b.v, book: b.b, title: b.t, chapter: ch + 1, verse: rest + 1 };
  }
}

let indexPromise: Promise<VerseIndex> | null = null;
export const loadVerseIndex = () => (indexPromise ??= loadLayout().then((l) => new VerseIndex(l)));

/** "Alma 32:21", or "Enos 1:3" style for one-chapter books. */
export const formatRef = (r: VerseRef) => `${r.title} ${r.chapter}:${r.verse}`;
/** "Alma 32:21–23", or "Alma 32:41 – 33:2" across chapters. */
export function formatRange(index: VerseIndex, a: number, b: number) {
  const r1 = index.ref(a), r2 = index.ref(b);
  if (a === b) return formatRef(r1);
  if (r1.book === r2.book && r1.chapter === r2.chapter) return `${formatRef(r1)}–${r2.verse}`;
  return `${formatRef(r1)} – ${r2.book === r1.book ? `${r2.chapter}:${r2.verse}` : formatRef(r2)}`;
}
export const refPath = (r: VerseRef) => `/${r.volume}/${r.book}/${r.chapter}#v${r.verse}`;
