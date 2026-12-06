/**
 * The scripture text is static JSON in public/scriptures/, written by
 * scripts/build-scriptures.mjs. Shapes here must match what that script writes.
 */

export type BookSummary = { id: string; title: string; chapters: number };
export type Volume = { id: string; title: string; chapterLabel: string; books: BookSummary[] };
export type Library = { volumes: Volume[] };

export type Chapter = { n: number; verses: string[] };
export type Book = { volume: string; id: string; title: string; chapters: Chapter[] };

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

export const loadLibrary = () => getJson<Library>("/scriptures/index.json");
export const loadBook = (volume: string, book: string) => getJson<Book>(`/scriptures/${volume}/${book}.json`);

/** Stable id for a verse, used in Firestore (notes, highlights): "bofm.1-ne.3.7". */
export const verseRef = (volume: string, book: string, chapter: number, verse: number) =>
  `${volume}.${book}.${chapter}.${verse}`;
