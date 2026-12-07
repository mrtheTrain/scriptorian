// Chiasmus candidates: passages whose wording mirrors itself (A B C … C′ B′ A′). These are
// candidates found by counting, for a reader to weigh, never claims.
//
// Within a verse or two: the longest mirrored sequence of content words (a palindromic
//   subsequence), e.g. "the first shall be last, and the last shall be first".
// Across verses (Alma 36 style): verses are paired when they share an uncommon word, and the
//   longest nested set of pairs is found for every stretch of a chapter.

const stem = (w) => w.replace(/(?:eth|est|ed|s)$/, "") || w;

/** Longest palindromic subsequence where match(i, j) says whether units i and j mirror; returns the pairs. */
function mirrored(n, match) {
  const dp = Array.from({ length: n }, () => new Int16Array(n));
  for (let len = 2; len <= n; len++)
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      let best = Math.max(dp[i + 1][j], dp[i][j - 1]);
      if (match(i, j)) best = Math.max(best, (len > 2 ? dp[i + 1][j - 1] : 0) + 1);
      dp[i][j] = best;
    }
  const pairs = (i, j) => {
    const out = [];
    while (i < j) {
      if (match(i, j) && dp[i][j] === (j - i > 1 ? dp[i + 1][j - 1] : 0) + 1) {
        out.push([i, j]);
        i++, j--;
      } else if (dp[i][j] === dp[i + 1][j]) i++;
      else j--;
    }
    return out;
  };
  return { dp, pairs };
}

export function chiasmus({ books, verses, chapterRange }, isContentWord) {
  // A fixed seed, so every build finds the same candidates.
  let seed = 1828;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  // How many verses each word is in, to keep only uncommon words for verse pairing.
  const df = new Map();
  for (const v of verses) for (const w of new Set(v.tokens.filter(isContentWord).map(stem))) df.set(w, (df.get(w) ?? 0) + 1);
  const idf = (w) => Math.log(verses.length / (df.get(w) ?? 1));
  // The commonest spelling of each stem, for showing ("branche" -> "branches").
  const forms = new Map();
  for (const v of verses) for (const t of v.tokens) if (isContentWord(t)) forms.set(stem(t), forms.get(stem(t)) ?? t);
  const display = (w) => forms.get(w) ?? w;

  // ---- Within a verse (or a verse and the next) ----
  const small = [];
  for (let id = 0; id < verses.length; id++) {
    for (const span of [1, 2]) {
      const vs = verses.slice(id, id + span);
      if (vs.length < span || vs.some((v) => v.book !== verses[id].book || v.chapter !== verses[id].chapter)) continue;
      const words = vs.flatMap((v) => v.tokens).filter(isContentWord).map(stem);
      if (words.length < 6 || words.length > 60) continue;
      const { dp, pairs } = mirrored(words.length, (i, j) => words[i] === words[j]);
      if (dp[0][words.length - 1] < 3) continue;
      const p = pairs(0, words.length - 1);
      const distinct = new Set(p.map(([i]) => words[i]));
      if (distinct.size < 3) continue;
      // Tight structures score higher: the matched words should be a good share of the passage.
      const covered = (p[0][1] - p[0][0] + 1) / words.length;
      const score = [...distinct].reduce((s, w) => s + idf(w), 0) * covered * (2 * p.length) / (p[0][1] - p[0][0] + 1);
      if (span === 2 && small.length && small[small.length - 1].id === id) continue;
      small.push({ id, span, levels: p.length, words: p.map(([i]) => display(words[i])), score });
    }
  }
  small.sort((a, b) => b.score - a.score);

  // ---- Across verses ----
  const big = [];
  for (const b of books)
    for (let ch = 1; ch <= b.c.length; ch++) {
      const [first, last] = chapterRange(b.i, ch);
      const n = last - first + 1;
      if (n < 7 || n > 180) continue;
      // Pairing words are uncommon in the scriptures and appear in at most four verses of this
      // chapter, so a chapter that simply repeats its vocabulary (Leviticus 13) doesn't mirror itself.
      const sets = [];
      for (let k = 0; k < n; k++) sets.push(new Set(verses[first + k].tokens.filter(isContentWord).map(stem).filter((w) => w.length > 2 && (df.get(w) ?? 0) <= 800)));
      const inChapter = new Map();
      for (const set of sets) for (const w of set) inChapter.set(w, (inChapter.get(w) ?? 0) + 1);
      for (const set of sets) for (const w of [...set]) if (inChapter.get(w) > 4) set.delete(w);
      const sharedCache = new Map();
      const shared = (a, b) => {
        const key = a < b ? a * 1000 + b : b * 1000 + a;
        if (!sharedCache.has(key)) {
          let best = null;
          for (const w of sets[a]) if (sets[b].has(w) && (!best || idf(w) > idf(best))) best = w;
          sharedCache.set(key, best);
        }
        return sharedCache.get(key);
      };
      /** The best stretch of verses in this order: many mirrored levels, densely packed. */
      const bestStretch = (order) => {
        const match = (i, j) => j - i >= 2 && shared(order[i], order[j]) !== null; // neighbors share words by continuity
        const { dp, pairs } = mirrored(n, match);
        let best = null;
        for (let i = 0; i < n; i++)
          for (let j = i + 6; j < Math.min(n, i + 60); j++) {
            const levels = dp[i][j];
            if (levels < 4) continue;
            const density = (2 * levels) / (j - i + 1);
            const score = levels * density;
            if (!best || score > best.score) best = { i, j, levels, density, score, pairs };
          }
        return best;
      };
      const identity = Array.from({ length: n }, (_, k) => k);
      const best = bestStretch(identity);
      if (!best || best.levels < 5) continue;
      // Compare with the same verses shuffled: keep only structures far beyond chance.
      const shuffledScores = [];
      for (let t = 0; t < 16; t++) {
        const order = [...identity];
        for (let k = n - 1; k > 0; k--) {
          const r = Math.floor(rand() * (k + 1));
          [order[k], order[r]] = [order[r], order[k]];
        }
        shuffledScores.push(bestStretch(order)?.score ?? 0);
      }
      const mean = shuffledScores.reduce((a, x) => a + x, 0) / shuffledScores.length;
      const sd = Math.sqrt(shuffledScores.reduce((a, x) => a + (x - mean) ** 2, 0) / shuffledScores.length) || 1;
      const z = (best.score - mean) / sd;
      if (z < 2.2) continue;
      const p = best.pairs(best.i, best.j).map(([i, j]) => [first + i, first + j, display(shared(i, j))]);
      if (new Set(p.map((x) => x[2])).size < 5) continue;
      big.push({ book: b.i, chapter: ch, levels: p.length, pairs: p, score: z });
    }
  big.sort((a, b) => b.score - a.score);

  return {
    small: small.slice(0, 300).map((c) => [c.id, c.span, c.words]),
    big: big.slice(0, 150).map((c) => [c.book, c.chapter, c.pairs]),
  };
}
