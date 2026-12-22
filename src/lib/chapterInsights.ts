/**
 * What the insights know about each chapter ("In this chapter" in the reader), in public/chapters/, written by
 * scripts/build-chapters.mjs from the finished insight data. Shapes must match scripts/insights/chapters.mjs.
 */
import type { NameKind } from "./insights";

/** [label, kind, verses naming it here, volume (only when another name shares the label, and never "all")] */
export type ChapterName = [string, NameKind, number, string?];
/** [verse, question] */
export type ChapterQuestion = [number, string];
/** [first verse, last verse, opening words, [first verse id, last verse id] in each other book] */
export type ChapterShared = [number, number, string, [number, number][]];
/** [verse, verses spanned, mirrored words outside-in] */
export type ChapterMirror = [number, number, string[]];
/** [headword, part of speech, the sense that cites this chapter, verses, the word as the verse has it (when it differs)] */
export type ChapterWebster = [string, string, string, number[], string?];
export type ChapterInsights = {
  names?: ChapterName[];
  questions?: ChapterQuestion[];
  /** Longest first. */
  shared?: ChapterShared[];
  mirrors?: ChapterMirror[];
  /** When verses mirror each other across the chapter: [levels, first verse, last verse]. */
  mirrored?: [number, number, number];
  /** The rarest words first. */
  webster?: ChapterWebster[];
};

const cache = new Map<string, Promise<ChapterInsights[]>>();

/** Every chapter of a book, in order. */
export function loadChapterInsights(volume: string, book: string): Promise<ChapterInsights[]> {
  const path = `/chapters/${volume}/${book}.json`;
  let p = cache.get(path);
  if (!p) {
    p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return r.json() as Promise<ChapterInsights[]>;
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}

const count = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : []);

/** "5 names, 3 questions, 2 shared passages", or "" when there is nothing. */
export function chapterCounts(c: ChapterInsights | undefined): string {
  if (!c) return "";
  return [
    ...count(c.names?.length ?? 0, "name"),
    ...count(c.questions?.length ?? 0, "question"),
    ...count(c.shared?.length ?? 0, "shared passage"),
    ...count((c.mirrors?.length ?? 0) + (c.mirrored ? 1 : 0), "mirrored passage"),
    ...count(c.webster?.length ?? 0, "word", "words").map((s) => `${s} Webster defines from it`),
  ].join(", ");
}
