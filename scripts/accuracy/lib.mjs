// Pure helpers for the dictionary accuracy test (see docs/dictionary-accuracy.md). No file access.

/** Small seeded random generator (mulberry32), so a sample can be drawn again exactly. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n different whole numbers below `size`, in random order: any first part is itself a random sample. */
export function pick(size, n, random) {
  const seen = new Set();
  while (seen.size < Math.min(n, size)) seen.add(Math.floor(random() * size));
  return [...seen];
}

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/æ/gi, "ae").replace(/œ/gi, "oe").toLowerCase();

/** Words for scoring: case, accents and punctuation don't count, except inside a word ("'" and "-" dropped). */
export const tokens = (s) =>
  plain(s).replace(/['’‘\-]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The dictionary's key for a headword as printed. */
export const keyOf = (h) => plain(h).replace(/[^a-z\- ]/g, "").trim().replace(/\s+/g, "-");

/**
 * Fewest word changes (wrong, missing or extra) between the true words and ours. With `inside`, ours may
 * be a longer text that contains the passage: words before and after it are free.
 */
export function wordErrors(truth, ours, inside = false) {
  let prev = Array.from({ length: ours.length + 1 }, (_, j) => (inside ? 0 : j));
  for (let i = 1; i <= truth.length; i++) {
    const row = [i];
    for (let j = 1; j <= ours.length; j++) {
      row[j] = Math.min(prev[j - 1] + (truth[i - 1] === ours[j - 1] ? 0 : 1), prev[j] + 1, row[j - 1] + 1);
    }
    prev = row;
  }
  return inside ? prev.reduce((a, b) => Math.min(a, b)) : prev[ours.length];
}

/** Errors over words across passages, with a 95% interval from resampling whole passages. */
export function errorRate(rows, random = rng(1), rounds = 2000) {
  const rate = (rs) => {
    let e = 0, w = 0;
    for (const r of rs) { e += r.errors; w += r.words; }
    return w ? e / w : 0;
  };
  const errors = rows.reduce((a, r) => a + r.errors, 0);
  const words = rows.reduce((a, r) => a + r.words, 0);
  const sims = Array.from({ length: rows.length ? rounds : 0 }, () =>
    rate(rows.map(() => rows[Math.floor(random() * rows.length)]))).sort((a, b) => a - b);
  return { errors, words, rate: rate(rows), low: sims[Math.floor(rounds * 0.025)] ?? 0, high: sims[Math.floor(rounds * 0.975)] ?? 0 };
}

/** Share with a 95% Wilson interval. */
export function share(hits, n) {
  if (!n) return { hits, n, rate: 0, low: 0, high: 1 };
  const z = 1.96, p = hits / n, d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { hits, n, rate: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}

/** Where each word of the scan's text stands, for `locate`. Very common words are left out. */
export function wordIndex(words, common = 4000) {
  const index = new Map();
  words.forEach((w, i) => {
    const at = index.get(w);
    if (at) at.push(i);
    else index.set(w, [i]);
  });
  for (const [w, at] of index) if (at.length > common) index.delete(w);
  return { at: index, words };
}

/**
 * Finds a passage in the scan's words: each word votes for the places it could start, rare words
 * most. `own` is the share of the passage's own words found there. `context` is the passage with its surroundings, `from`/`to` the passage inside it. Returns the
 * positions of the passage's own words (or its estimated place) or null when nothing agrees.
 */
export function locate({ at: index, words }, context, from, to) {
  const votes = new Map();
  context.forEach((w, i) => {
    const at = index.get(w);
    if (!at) return;
    for (const p of at) {
      const b = Math.floor((p - i) / 20);
      votes.set(b, (votes.get(b) ?? 0) + 1 / Math.sqrt(at.length));
    }
  });
  let best = null, top = 0;
  for (const [b, v] of votes) {
    const sum = v + (votes.get(b + 1) ?? 0);
    if (sum > top) { top = sum; best = b; }
  }
  if (best === null) return null;
  // Now that the place is known, common words count too.
  const near = (w, i) => {
    const out = [];
    for (let p = Math.max(0, (best - 1) * 20 + i); p < (best + 3) * 20 + i; p++) if (words[p] === w) out.push(p);
    return out;
  };
  const agreeing = context.filter((w, i) => near(w, i).length).length;
  if (agreeing < 4) return null;
  const start = best * 20 + 20;
  const own = [];
  for (let i = from; i < to; i++) {
    const p = near(context[i], i).sort((a, b) => Math.abs(a - i - start) - Math.abs(b - i - start))[0];
    if (p !== undefined) own.push(p);
  }
  return { positions: own.length ? own : [start + from], agreeing: agreeing / context.length, own: own.length / Math.max(1, to - from) };
}
