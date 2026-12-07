// Long passages that two different books share word for word: Isaiah in 2 Nephi, Malachi in
// 3 Nephi, Kings and Chronicles, the Gospels. Every run of N words is hashed; runs found in two
// books are chained along their diagonal into passages. Runs found in many places (set phrases
// like "and it came to pass that") are ignored.
const N = 7; // words in a seed run
const MAX_PLACES = 12; // a run found in more places than this is a formula, not a quotation
const MIN_WORDS = 12; // shortest passage kept

export function quotations({ books, verses }) {
  const tokens = [], verseOf = [];
  for (const v of verses)
    for (const t of v.tokens) {
      tokens.push(t);
      verseOf.push(v.id);
    }
  const bookOf = (pos) => verses[verseOf[pos]].book;

  const places = new Map();
  for (let p = 0; p + N <= tokens.length; p++) {
    const key = tokens.slice(p, p + N).join(" ");
    const list = places.get(key);
    if (!list) places.set(key, [p]);
    else if (list.length <= MAX_PLACES) list.push(p);
  }

  // Seeds grouped by (book pair, diagonal): the same offset between the two texts.
  const diagonals = new Map();
  for (const list of places.values()) {
    if (list.length < 2 || list.length > MAX_PLACES) continue;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (bookOf(a) === bookOf(b)) continue;
        const key = `${bookOf(a)}:${bookOf(b)}:${b - a}`;
        let d = diagonals.get(key);
        if (!d) diagonals.set(key, (d = []));
        d.push(a);
      }
  }

  const passages = [];
  for (const [key, starts] of diagonals) {
    const offset = Number(key.split(":")[2]);
    starts.sort((x, y) => x - y);
    let s = starts[0], e = starts[0];
    const flush = () => {
      const words = e - s + N;
      if (words >= MIN_WORDS) {
        const a0 = verseOf[s], a1 = verseOf[e + N - 1], b0 = verseOf[s + offset], b1 = verseOf[e + N - 1 + offset];
        passages.push([a0, a1, b0, b1, words, tokens.slice(s, Math.min(s + 14, e + N)).join(" ")]);
      }
    };
    for (let k = 1; k < starts.length; k++) {
      if (starts[k] <= e + 12) e = starts[k]; // allow a few words of difference
      else {
        flush();
        s = e = starts[k];
      }
    }
    flush();
  }
  // Join pieces of one quotation that a changed or added word split onto neighboring diagonals.
  passages.sort((x, y) => verses[x[0]].book - verses[y[0]].book || verses[x[2]].book - verses[y[2]].book || x[0] - y[0] || x[2] - y[2]);
  const joined = [];
  for (const p of passages) {
    const cur = joined[joined.length - 1];
    if (cur && verses[cur[0]].book === verses[p[0]].book && verses[cur[2]].book === verses[p[2]].book && p[0] <= cur[1] + 1 && p[2] >= cur[2] && p[2] <= cur[3] + 1) {
      cur[1] = Math.max(cur[1], p[1]);
      cur[3] = Math.max(cur[3], p[3]);
      cur[4] += p[4];
    } else joined.push([...p]);
  }
  passages.length = 0;
  passages.push(...joined.sort((x, y) => y[4] - x[4]));

  // Shared words between each pair of books (for the arc diagram).
  const pairs = new Map();
  for (const p of passages) {
    const a = verses[p[0]].book, b = verses[p[2]].book;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const cur = pairs.get(key) ?? [0, 0];
    pairs.set(key, [cur[0] + p[4], cur[1] + 1]);
  }
  return {
    pairs: [...pairs].map(([k, [words, count]]) => [...k.split(":").map(Number), words, count]).sort((x, y) => y[2] - x[2]),
    passages: passages.slice(0, 4000),
    total: passages.length,
  };
}
