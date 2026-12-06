/**
 * Word statistics shared by the browser and the build (scripts/build-stats.mjs imports this file
 * directly; Node strips the types). Keep it free of browser APIs and TypeScript-only syntax.
 */

/** Lowercase words of a verse, possessives folded in ("Lord's" -> "lord"). */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const m of text.toLowerCase().matchAll(/[a-z]+(?:['’][a-z]+)*/g)) {
    out.push(m[0].replace(/['’]s$/, "").replace(/’/g, "'"));
  }
  return out;
}

/**
 * Words left out of clouds, collocations and related-verse matching: grammar words, the KJV's
 * archaic pronouns and verb forms, and narrative glue ("came to pass", "behold"). They are still
 * counted in totals and indexed for search, except the INDEX_SKIP words.
 */
export const STOP_WORDS = new Set(
  (
    "a about above after again against all also am an and any are as at be because been before being below between both but by " +
    "can could did do does doing down during each few for from further had has have having he her here hers herself him himself his " +
    "how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out " +
    "over own same she should so some such than that the their theirs them themselves then there these they this those through to too " +
    "under until up upon very was we were what when where which while who whom why will with would you your yours yourself yourselves " +
    "thee thou thy thine ye hath hast doth dost art shalt wilt saith unto shall may might must also even yea nay lo behold verily " +
    "came come pass passed went go said say says let us one o oh thereof therein thereby wherefore whereby therefore thus also hither " +
    "thither whither hence according neither either every whosoever whatsoever forth again amongst among though although yet upon " +
    "made make many much things thing put"
  ).split(/\s+/),
);

/** Words too common to index for search (no word page): the grammar core. */
export const INDEX_SKIP = new Set(
  "a an and are as at be but by for from he his i in is it not of on or that the they them this to was were with".split(" "),
);

export const isContentWord = (w: string) => w.length > 1 && !STOP_WORDS.has(w);

/** Count words in a list of verses. */
export function countWords(verses: string[]): { counts: Map<string, number>; total: number } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const v of verses)
    for (const w of tokenize(v)) {
      total++;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  return { counts, total };
}

/**
 * Dunning's log-likelihood (G²) for a word used `a` times in a selection of `n` words and `b` times
 * in the rest (`m` words). Positive when the word is overused in the selection, negative when underused.
 * A G² above 10.83 is significant at p < 0.001.
 */
export function keyness(a: number, n: number, b: number, m: number): number {
  const e1 = (n * (a + b)) / (n + m);
  const e2 = (m * (a + b)) / (n + m);
  const g2 = 2 * ((a > 0 ? a * Math.log(a / e1) : 0) + (b > 0 ? b * Math.log(b / e2) : 0));
  return a / n >= b / Math.max(m, 1) ? g2 : -g2;
}

export type WordScore = { word: string; count: number; score: number };

/** The most frequent content words. */
export function topWords(counts: Map<string, number>, limit: number): WordScore[] {
  return [...counts]
    .filter(([w]) => isContentWord(w))
    .sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count, score: count }));
}

/**
 * Content words used far more in the selection than in the rest of the scriptures, by G².
 * `corpus` holds counts for all the scriptures (the selection included).
 */
export function distinctiveWords(
  counts: Map<string, number>,
  total: number,
  corpus: Map<string, number>,
  corpusTotal: number,
  limit: number,
  minCount = 3,
): WordScore[] {
  const out: WordScore[] = [];
  for (const [word, a] of counts) {
    if (a < minCount || !isContentWord(word)) continue;
    const b = Math.max((corpus.get(word) ?? a) - a, 0);
    const g = keyness(a, total, b, corpusTotal - total);
    if (g > 10.83) out.push({ word, count: a, score: g });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}
