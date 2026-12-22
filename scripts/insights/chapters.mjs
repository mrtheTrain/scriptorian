// What the insights know about each chapter, gathered from the finished insight data so the reader can
// show it beside the text: the names in it, the questions asked, passages other books share, mirrored
// wording, and the definitions in Webster's 1828 dictionary that cite it. Shapes: src/lib/chapterInsights.ts.
import { findCitations } from "../../src/lib/citations.ts";
import { INDEX_SKIP, isContentWord, tokenize } from "../../src/lib/textstats.ts";

/** How sure a citation must be before it's shown, in nats: under about a 1 in 20 chance of fitting a wrong chapter. */
const SURE = 3;
const SENSE_LENGTH = 170;

/** Every chapter as [first verse id, last verse id], and which chapter a verse is in. */
function chapterMap({ books, verses, chapterRange }) {
  const chapterOf = (id) => ({ book: verses[id].book, chapter: verses[id].chapter });
  const range = (book, chapter) => chapterRange(book, chapter);
  return { books, chapterOf, range };
}

/**
 * The words of a run ("the god of abraham and") as these verses print them. Two books can differ by a few
 * words, so it's as much of the run as stands here, or else the verses' own first words.
 */
export function printed(run, text) {
  const words = run.split(" ").filter(Boolean).map((w) => w.replace(/'/g, "['’]"));
  for (let n = words.length; n >= 5; n--) {
    const m = text.match(new RegExp(String.raw`\b${words.slice(0, n).join(String.raw`(?:['’]s)?[^A-Za-z]+`)}\b`, "i"));
    if (m) return m[0];
  }
  return text.split(" ").slice(0, 14).join(" ");
}

/** Words two runs have in common, out of all the words in either (0-1; two empty runs are alike). */
function likeness(a, b) {
  const A = new Set(a), B = new Set(b);
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both || 1) || (A.size + B.size ? 0 : 1);
}

/** Passages shared with other books, one row per run of verses in this chapter. */
export function sharedByChapter(corpus, passages) {
  const { verses } = corpus;
  const { chapterOf, range } = chapterMap(corpus);
  /** The verse from `from` to `to` closest to verse `id`: where a passage that runs on into another chapter picks up. */
  const counterpart = (id, from, to) => {
    let best = from, score = -1;
    for (let k = from; k <= to; k++) {
      const s = likeness(verses[id].tokens, verses[k].tokens);
      if (s > score) (best = k), (score = s);
    }
    return best;
  };
  const chapters = new Map(); // "book:chapter" -> rows
  for (const [a0, a1, b0, b1, words, opening] of passages)
    for (const [x0, x1, y0, y1] of [[a0, a1, b0, b1], [b0, b1, a0, a1]]) {
      const { book } = verses[x0];
      for (let chapter = chapterOf(x0).chapter; chapter <= chapterOf(x1).chapter; chapter++) {
        const [first, last] = range(book, chapter);
        const from = Math.max(first, x0), to = Math.min(last, x1);
        const whole = from === x0 && to === x1;
        const other = whole ? [y0, y1] : [from === x0 ? y0 : counterpart(from, y0, y1), to === x1 ? y1 : counterpart(to, y0, y1)];
        if (other[1] < other[0]) other[1] = other[0];
        const key = `${book}:${chapter}`;
        if (!chapters.has(key)) chapters.set(key, []);
        chapters.get(key).push({ from, to, other, words: (words * (to - from + 1)) / (x1 - x0 + 1), opening: from === x0 ? opening : "" });
      }
    }
  const out = new Map();
  for (const [key, rows] of chapters) {
    rows.sort((a, b) => b.words - a.words);
    // A short run inside a longer passage shared with the same book adds nothing.
    const kept = rows.filter((r, i) => !rows.slice(0, i).some((k) => k.from <= r.from && k.to >= r.to && verses[k.other[0]].book === verses[r.other[0]].book));
    const groups = [];
    for (const r of kept) {
      // The same words found in several books make one row; other words of the same verse make their own.
      const words = tokenize(r.opening);
      const same = groups.find((g) => g.from === r.from && g.to === r.to && likeness(g.words, words) > 0.5);
      if (same) same.row[3].push(r.other);
      else {
        const start = printed(r.opening, verses.slice(r.from, Math.min(r.to, r.from + 2) + 1).map((v) => v.text).join(" "));
        groups.push({ from: r.from, to: r.to, words, row: [verses[r.from].verse, verses[r.to].verse, start.replace(/([.:;?!])\s+\S+(?:\s\S+)?$/, "$1").replace(/[,;:.]$/, ""), [r.other]] });
      }
    }
    out.set(key, groups.map((g) => g.row));
  }
  return out;
}

const logFactorial = (n) => {
  let s = 0;
  for (let i = 2; i <= n; i++) s += Math.log(i);
  return s;
};

/** A paragraph that opens with where the word comes from ("[L. firmamentum…", "s as z. [Fr. from…"; the scan reads some brackets as "(" or "|"). */
const isEtymology = (p) => /^.{0,30}(?:\[|[(|]\s?(?:Sax|Fr|I'r|L|It|Sp|Gr|D|G|W|Ir|Norm|Low|Dan|Sw|Heb|from|See)\b)/.test(p);

/** A paragraph that starts a sense: "3. Body;", "To take in hand, to undertake;", "Also, to depart from;". */
const startsSense = (p, key) =>
  /^\W{0,3}\d+\.\s/.test(p) || /^(?:Also, (?:and|to)|To [\w' -]{1,40}, (?:or|to|is))\b/.test(p) || new RegExp(String.raw`^[A-Z][\w' -]{0,30}\b${key}\w*\b[\w' -]{0,30}, (?:to|the|an?|in|is|not)\b`, "i").test(p);

/** The sense a paragraph belongs to: itself, or the numbered sense or set phrase above it that it illustrates. */
export function senseText(paragraphs, i, key) {
  let k = i;
  while (k > 0 && !startsSense(paragraphs[k], key) && !isEtymology(paragraphs[k - 1])) k--;
  return shorten(paragraphs[k]);
}

// A citation as the scan may have it: "Rom. x.", "Rev. in." (for iii.), "2 Cor. xi. 5."
const NUMERAL = "[ivxlcnmyueIVXLCJU1]{1,8}";
const CITED = String.raw`(?:(?:[123]|I{1,3})\s?)?[A-Z][a-z]{1,6}(?:\.\s*${NUMERAL}\b[.,;]?|,\s*${NUMERAL}\.)(?:\s*\d+\b[.,]?)?`;
/** What Webster writes when he is explaining, not quoting. */
const EXPLAINS = /;|, to |\b(?:applied|called|denotes?|expresse[sd]|represents?|sense|signif\w+|spoken|used)\b|^That is/;

/**
 * One paragraph can run through several senses, each with its citations ("Self-righteous. Rev. iii. Rich in
 * mercy, spoken of God. Rom. x."). The words between the last citation and this one, when they are a meaning
 * of their own and not the verse quoted; otherwise null.
 */
export function ownSense(before, verseWords) {
  const text = before.replace(new RegExp(`(?:${CITED}\\s*)+$`), ""); // others cited along with this one
  const last = [...text.matchAll(new RegExp(`\\b${CITED}`, "g"))].at(-1);
  if (!last) return null;
  const own = text.slice(last.index + last[0].length).replace(/^[\W\d_]+/, "");
  const words = tokenize(own).filter(isContentWord);
  if (words.length < 3 || !/^[A-Z]/.test(own) || !EXPLAINS.test(own) || /\b(?:Arm|Ch|Gr|Heb|L|Sax|Syr)\.\s/.test(own)) return null;
  if (words.filter((w) => verseWords.has(w)).length / words.length >= 0.4) return null;
  return shorten(own);
}

/**
 * A paragraph without a number that explains a phrase ("Cities of refuge, among the Israelites, certain cities
 * appointed…", "The cords of a man are…") instead of quoting: few of its words are the verse's.
 */
function explains(p, key, quoted, same) {
  if (!/^[A-Z]/.test(p) || quoted.length < 5 || same.length / quoted.length >= 0.3) return false;
  return (
    /\b(?:called|compared|denotes?|scriptur(?:al|e)|sense|signif\w+|that is|used)\b|, is to\b/i.test(p) ||
    new RegExp(String.raw`^(?:[\w'-]+ ){0,3}${key}\w*(?: [\w'-]+){0,2}, (?!and\b)`, "i").test(p) ||
    new RegExp(String.raw`^(?:The )?${key}\w* of (?:[\w'-]+ ){1,3}(?:are|is)\b`, "i").test(p)
  );
}

/** A sense without its number and the rest, cut to a sentence or two. */
function shorten(paragraph) {
  const text = paragraph
    .replace(/^\W{0,3}\d+\.\s*/, "")
    .replace(/^\{[^}|\]]{0,30}[}|\]]\s*/, "") // "{from fat.|"
    .replace(/^(?:[a-z]{1,3}\.\s+)+(?=[A-Z])/, "") // the end of a part of speech ("v. t.")
    .replace(/^(?:[a-z] as [a-z]+|[a-z]+['’][a-z]*)\.\s+(?=[A-Z])/, "") // how it's said ("s as z.", "naut'y.")
    .replace(/^['‘’]+(?=[A-Z])/, "")
    .trim();
  if (text.length <= SENSE_LENGTH) return text;
  const cut = text.slice(0, SENSE_LENGTH);
  const sentence = cut.match(/^.{40,}[a-z)]\.(?=\s+[A-Z])/);
  return sentence ? sentence[0] : `${cut.replace(/[\s,;:]+\S*$/, "")}…`;
}

/**
 * Webster's definitions that cite each chapter of the Bible. He gives a chapter ("Heb. xi."), rarely a verse,
 * and the scan misreads some of the numerals, so a citation counts only when the chapter really has the
 * word, weighed by how rare the word is and how many of the words he quotes stand in the same verse.
 */
export function websterByChapter(corpus, dictionary, forms) {
  const { books, verses } = corpus;
  const { range } = chapterMap(corpus);
  const bookOf = new Map(books.map((b) => [`${b.v}/${b.b}`, b]));
  const bible = books.filter((b) => b.v === "ot" || b.v === "nt");
  const words = new Map(); // verse id -> its words and their headwords
  const inChapters = new Map(), inVerses = new Map();
  let chapterCount = 0;
  const add = (m, w) => m.set(w, (m.get(w) ?? 0) + 1);
  for (const b of bible)
    b.c.forEach((_, i) => {
      const [first, last] = range(b.i, i + 1);
      const all = new Set();
      for (let id = first; id <= last; id++) {
        const set = new Set(verses[id].tokens.flatMap((w) => (forms[w] ? [w, forms[w]] : [w])));
        words.set(id, set);
        for (const w of set) add(inVerses, w), all.add(w);
      }
      for (const w of all) add(inChapters, w);
      chapterCount++;
    });

  const out = new Map();
  const counts = { cited: 0, kept: 0 };
  const chapters = (v, b) => bookOf.get(`${v}/${b}`)?.c.length;
  for (const [key, entries] of Object.entries(dictionary)) {
    if (INDEX_SKIP.has(key)) continue; // "that", "with"
    for (const e of entries)
      e.p.forEach((p, i) => {
        let after = 0;
        for (const c of findCitations(p, chapters)) {
          counts.cited++;
          const quoted = [...new Set(tokenize(p.slice(after, c.start)).filter((w) => isContentWord(w) && w !== key && forms[w] !== key))];
          after = c.end;
          const { i: book } = bookOf.get(`${c.volume}/${c.book}`);
          const [first, last] = range(book, c.chapter);
          const uses = [];
          for (let id = first; id <= last; id++) if (words.get(id).has(key)) uses.push({ id, same: quoted.filter((w) => words.get(id).has(w)) });
          if (!uses.length) continue;
          // How unlikely it is that this many of the words he quotes would fall in one of these verses by chance.
          for (const u of uses) {
            const chance = u.same.reduce((s, w) => s - Math.log(inVerses.get(w) / words.size), 0);
            const ways = logFactorial(quoted.length) - logFactorial(u.same.length) - logFactorial(quoted.length - u.same.length) + Math.log(uses.length);
            u.sure = Math.max(0, chance - ways);
          }
          const given = uses.find((u) => verses[u.id].verse === c.verse);
          const best = uses.reduce((a, b) => (b.sure > a.sure ? b : a));
          if (!given && best.sure - Math.log(inChapters.get(key) / chapterCount) < SURE) continue;
          const at = given ? [given] : best.sure > 0 ? [best] : uses.slice(0, 4);
          const sense = ownSense(p.slice(0, c.start), words.get(at[0].id)) ?? (explains(p, key, quoted, at[0].same) ? shorten(p) : senseText(e.p, i, key));
          if (!/^\W{0,3}[A-Za-z].*[a-z]{3}/.test(sense) || /\[(?:Sax|L|Fr|Heb)\b/.test(sense) || isEtymology(sense)) continue;
          if (/^\W*(?:\w{1,2}\s)?(?:and |the )?(?:of|participle|plu|pp|ppr|pret)\b.{0,40}$/.test(sense)) continue; // "pp. of tread"
          counts.kept++;
          const surface = verses[at[0].id].tokens.find((w) => w === key || forms[w] === key);
          const chapter = `${book}:${c.chapter}`;
          if (!out.has(chapter)) out.set(chapter, []);
          out.get(chapter).push({ key, pos: e.pos ?? "", sense, at: at.map((u) => verses[u.id].verse), surface, rare: inChapters.get(key) });
        }
      });
  }

  const rows = new Map();
  for (const [chapter, list] of out) {
    const seen = new Set();
    rows.set(
      chapter,
      list
        .sort((a, b) => a.rare - b.rare) // the more unusual words first
        .filter((r) => {
          const id = `${r.key} ${r.at.join()}`;
          return !seen.has(id) && seen.add(id);
        })
        .map((r) => (r.surface === r.key ? [r.key, r.pos, r.sense, r.at] : [r.key, r.pos, r.sense, r.at, r.surface])),
    );
  }
  return { rows, counts };
}

/** One entry per book, each a list of its chapters. */
export function chapters(corpus, { names, questions, passages, chiasmus, dictionary, forms }) {
  const { books, verses } = corpus;
  const out = books.map((b) => b.c.map(() => ({})));
  const at = (id) => out[verses[id].book][verses[id].chapter - 1];

  const labels = new Map();
  for (const [label] of names.nodes) labels.set(label, (labels.get(label) ?? 0) + 1);
  for (const [label, kind, volume, ids] of names.nodes) {
    const mentions = new Map();
    for (const id of new Set(ids)) mentions.set(at(id), (mentions.get(at(id)) ?? 0) + 1);
    for (const [chapter, n] of mentions) (chapter.names ??= []).push(labels.get(label) > 1 && volume !== "all" ? [label, kind, n, volume] : [label, kind, n]);
  }
  for (const [id, text] of questions) (at(id).questions ??= []).push([verses[id].verse, text]);
  for (const [id, span, words] of chiasmus.small) (at(id).mirrors ??= []).push([verses[id].verse, span, words]);
  for (const [book, chapter, pairs] of chiasmus.big) out[book][chapter - 1].mirrored = [pairs.length, verses[pairs[0][0]].verse, verses[pairs[0][1]].verse];
  const put = (map, field) => {
    for (const [key, rows] of map) {
      const [book, chapter] = key.split(":").map(Number);
      out[book][chapter - 1][field] = rows;
    }
  };
  put(sharedByChapter(corpus, passages), "shared");
  const webster = websterByChapter(corpus, dictionary, forms);
  put(webster.rows, "webster");
  for (const book of out)
    for (const c of book) {
      c.names?.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1));
      c.questions?.sort((a, b) => a[0] - b[0]);
      c.mirrors?.sort((a, b) => a[0] - b[0]);
    }
  return { books: out, webster: webster.counts };
}
