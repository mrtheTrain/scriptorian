/**
 * The chiasmus mirror map: which verses of a chapter share uncommon words, and the longest nested
 * set of such pairs (A B C … C′ B′ A′). Pure functions, used by the Mirrored passages page and tests.
 * The stemming matches scripts/insights/chiasmus.mjs.
 */
import { isContentWord, tokenize } from "./textstats";

export const stem = (w: string) => w.replace(/(?:eth|est|ed|s)$/, "") || w;

/** The longest set of nested pairs (a palindromic subsequence) where match(i, j) says units i and j mirror. */
export function mirrored(n: number, match: (i: number, j: number) => boolean): [number, number][] {
  if (n < 2) return [];
  const dp = Array.from({ length: n }, () => new Int16Array(n));
  for (let len = 2; len <= n; len++)
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      let best = Math.max(dp[i + 1][j], dp[i][j - 1]);
      if (match(i, j)) best = Math.max(best, (len > 2 ? dp[i + 1][j - 1] : 0) + 1);
      dp[i][j] = best;
    }
  const out: [number, number][] = [];
  let i = 0, j = n - 1;
  while (i < j) {
    if (match(i, j) && dp[i][j] === (j - i > 1 ? dp[i + 1][j - 1] : 0) + 1) out.push([i++, j--]);
    else if (dp[i][j] === dp[i + 1][j]) i++;
    else j--;
  }
  return out;
}

export type MirrorMap = {
  n: number;
  /** [verse index, verse index, shared words] for every pair at least two verses apart. */
  cells: [number, number, string[]][];
  /** The longest mirror, outside in. */
  pairs: [number, number][];
  shared: (i: number, j: number) => string[];
};

/**
 * A chapter's mirror map. `counts` are word totals for all the scriptures: words used more than
 * 1,200 times, or in more than four verses of the chapter, don't count as shared.
 */
export function mirrorMap(verses: string[], counts: Record<string, number>): MirrorMap {
  const n = verses.length;
  const sets = verses.map((t) => new Set(tokenize(t).filter(isContentWord).filter((w) => (counts[w] ?? 0) <= 1200).map(stem).filter((w) => w.length > 2)));
  const inChapter = new Map<string, number>();
  for (const s of sets) for (const w of s) inChapter.set(w, (inChapter.get(w) ?? 0) + 1);
  for (const s of sets) for (const w of [...s]) if ((inChapter.get(w) ?? 0) > 4) s.delete(w);
  const shared = (i: number, j: number) => [...sets[i]].filter((w) => sets[j].has(w));
  const cells: [number, number, string[]][] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      const s = shared(i, j);
      if (s.length) cells.push([i, j, s]);
    }
  const pairs = n > 2 ? mirrored(n, (i, j) => j - i >= 2 && shared(i, j).length > 0) : [];
  return { n, cells, pairs, shared };
}
