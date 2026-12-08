/**
 * Short summaries of the scriptures, static JSON in public/summaries/ (see CLAUDE.md, Summaries):
 * index.json lists, per volume, a volume summary and the books that have summaries;
 * <volume>/<book>.json holds the book summary and two to four sentences per chapter, each
 * covering a verse range. `npm run summaries:check` (scripts/lib/summaries-check.mjs) keeps
 * them consistent with the text.
 */

export type SummarySentence = { text: string; from: number; to: number };
export type ChapterSummary = { n: number; s: SummarySentence[] };
export type BookSummaries = {
  volume: string;
  book: string;
  summary: { text: string; chapters: number[] };
  chapters: ChapterSummary[];
};
export type SummaryIndex = { volumes: Record<string, { text: string; books: string[] }> };

let index: Promise<SummaryIndex> | null = null;
const books = new Map<string, Promise<BookSummaries | null>>();

/** The index, or an empty one if it can't be loaded (summaries are optional). */
export function loadSummaryIndex(): Promise<SummaryIndex> {
  index ??= fetch("/summaries/index.json")
    .then((r) => (r.ok ? (r.json() as Promise<SummaryIndex>) : { volumes: {} }))
    .catch(() => {
      index = null;
      return { volumes: {} };
    });
  return index;
}

/** A book's summaries, or null when the book has none. */
export function loadBookSummaries(volume: string, book: string): Promise<BookSummaries | null> {
  const key = `${volume}/${book}`;
  let p = books.get(key);
  if (!p) {
    p = loadSummaryIndex().then(async (ix) => {
      if (!ix.volumes[volume]?.books.includes(book)) return null;
      const r = await fetch(`/summaries/${key}.json`);
      return r.ok ? ((await r.json()) as BookSummaries) : null;
    });
    p.catch(() => books.delete(key));
    books.set(key, p);
  }
  return p;
}

/** "v. 3" or "vv. 3–9". */
export const verseRange = (s: SummarySentence) => (s.from === s.to ? `v. ${s.from}` : `vv. ${s.from}–${s.to}`);
