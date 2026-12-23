/** Two passages laid side by side, word by word: what Isaiah has where Nephi has something else. */

export type Difference = { here: string; there: string };

/** The word without case, punctuation or the hyphen that comes and goes ("plow-shares", "plowshares"). */
const plain = (w: string) => w.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9']/g, "");
/** Two words in the King James Bible, one in the later scriptures. */
const joined = (s: string) => s.replace(/\b(to)[ -](day|morrow|night)\b/gi, "$1$2").replace(/\b(for) (ever)\b/gi, "$1$2");
const wordsOf = (s: string) => joined(s).split(/[\s—]+/).filter((w) => plain(w));

/** Where the words of two texts part, in order; empty when they are the same. Case and punctuation don't count. */
export function differences(here: string, there: string): Difference[] {
  const [a, b] = [wordsOf(here), wordsOf(there)];
  const [x, y] = [a.map(plain), b.map(plain)];
  // The longest run of words in common, in order (not necessarily side by side).
  const len = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) len[i][j] = x[i] === y[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const out: Difference[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && x[i] === y[j]) {
      i++, j++;
      continue;
    }
    const [i0, j0] = [i, j];
    while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && x[i] === y[j])) {
      if (j >= b.length || (i < a.length && len[i + 1][j] >= len[i][j + 1])) i++;
      else j++;
    }
    const trim = (w: string[]) => w.join(" ").replace(/^[^\w']+|[^\w']+$/g, "");
    out.push({ here: trim(a.slice(i0, i)), there: trim(b.slice(j0, j)) });
  }
  return out;
}

/** How much of the two texts is the same, from 0 to 1. */
export function sameness(here: string, there: string): number {
  const [a, b] = [new Set(wordsOf(here).map(plain)), new Set(wordsOf(there).map(plain))];
  const both = [...a].filter((w) => b.has(w)).length;
  return both / (a.size + b.size - both || 1);
}
