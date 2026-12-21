// Builds the hymn set from the public-domain hymnals in scripts/lib/hymnals.mjs (OCR text from
// `npm run hymns:fetch`, in data/raw/hymns/), and links every hymn to the verses it quotes or draws
// on. Run after data:build, stats:build, embed:build and dict:build. Shapes: src/lib/hymns.ts.
//
// Output (committed):
//   public/hymns/index.json        books, and every hymn [id, title, book, number, author, other title]
//   public/hymns/<book>/<n>.json   one hymn: stanzas, and its links to verses
//   public/hymns/verses.json       verse id -> [hymn position in index, kind][] (the verse panel's list)
//   public/hymns/words.json        each hymnal's theme rates and favorite words beside the scriptures'
//
// Text: the first copy of each book is printed; other copies and printings vote on the words its OCR
// misread (scripts/lib/hymns-vote.mjs), then Webster's OCR repair (scripts/lib/ocr-repair.mjs) mends
// what is left. Quoted as printed, old spellings kept ("Saviour", "vail").
//
// Links, each a candidate for the reader to weigh, never a claim about what the author meant:
//   q  quotation: a run of words shared with a verse (at least four words, two of them content words,
//      and rare enough in the scriptures to point at one passage)
//   a  allusion: rare words a stanza shares with one verse, weighted by how rare (idf cosine)
//   m  meaning: the verses nearest the whole hymn in the search-by-meaning model's space
import { readFile, mkdir, rm, writeFile } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RAW_DIR } from "./volumes.mjs";
import { HYMNALS } from "./lib/hymnals.mjs";
import { splitLds, splitGh, readIndex, toStanzas, finishStanzas, sentenceCase, similarity } from "./lib/hymns-parse.mjs";
import { HYMN_FIXES } from "./lib/hymn-fixes.mjs";
import { makeVoter, suggest, applySuggestions } from "./lib/hymns-vote.mjs";
import { makeRepairer } from "./lib/ocr-repair.mjs";
import { lemmaCandidates } from "./lib/words.mjs";
import { loadCorpus } from "./insights/corpus.mjs";
import { tokenize, isContentWord, countWords, keyness } from "../src/lib/textstats.ts";
import { THEMES } from "../src/lib/themes.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public/hymns");
const SRC = join(RAW_DIR, "hymns");
const NO_MEANING = process.env.HYMNS_NO_MEANING === "1"; // skip the model (faster while tuning)

// ---------------------------------------------------------------------------------------------
// Words we know: the scriptures' and Webster's.
const corpus = await loadCorpus();
const scripture = new Map();
const capOnly = new Map();
for (const v of corpus.verses)
  for (const w of v.text.match(/[A-Za-z]+/g) ?? []) {
    const lw = w.toLowerCase();
    if (/^[a-z]/.test(w)) scripture.set(lw, (scripture.get(lw) ?? 0) + 1);
    else capOnly.set(lw, (capOnly.get(lw) ?? 0) + 1);
  }
const names = new Set([...capOnly.keys()].filter((w) => !scripture.has(w)));
const headwords = new Set();
for (const f of readdirSync(join(root, "public/dictionary")))
  if (/^[a-z_]{2}\.json$/.test(f)) for (const k of Object.keys(JSON.parse(await readFile(join(root, "public/dictionary", f), "utf8")))) headwords.add(k);
// Words of hymn verse the scriptures and Webster's headwords don't give.
const HYMN_WORDS = "saviour saviours savior thro tho e'en o'er ne'er e'er heav'n pow'r ev'ry 'tis 'twas hosanna hallelujah alleluia amen zion's millennium redeemer's latter".split(" ");
for (const w of HYMN_WORDS) headwords.add(w);
const knownMemo = new Map();
const known = (w) => {
  let k = knownMemo.get(w);
  if (k === undefined) {
    k = w.length > 0 && (headwords.has(w) || scripture.has(w) || names.has(w) || lemmaCandidates(w, { strict: true }).some((c) => headwords.has(c) || scripture.has(c)));
    knownMemo.set(w, k);
  }
  return k;
};
const isName = (w) => names.has(w) || ["jesus", "christ", "god", "lord", "saviour", "savior", "zion", "israel", "father", "spirit"].includes(w);

/**
 * A gospel hymn's first word sits under a drop cap the scan often cuts or garbles ("T) ESCUE the
 * perishing"). The book's first-line index usually prints it whole ("Rescue the perishing"): where
 * the words after the first agree with an index line, take the index's first word.
 */
function mendOpening(line, n, index) {
  const ws = line.split(/\s+/);
  const clean = (w) => w.toLowerCase().replace(/[^a-z']/g, "");
  const firstOk = (k) => ws.slice(0, k).every((w) => known(clean(w).replace(/^'/, "")) || /^[IO]$/.test(w));
  // The index lines nearest this number first, then first lines of the books already read (many
  // hymns are in both: "Rock of Ages", "Joy to the world").
  const entries = [...[...index].sort((a, b) => Math.abs(a[0] - n) - Math.abs(b[0] - n)), ...openings.map((l) => [0, l])];
  for (const [, entry] of entries) {
    const iw = entry.replace(/^[^A-Za-z']+/, "").split(/\s+/);
    if (iw.length < 3 || !known(clean(iw[0]).replace(/^'/, ""))) continue;
    // The index's second and third words, found among the line's first few words.
    for (let j = 1; j <= 3 && j + 1 < ws.length; j++) {
      if (clean(ws[j]) !== clean(iw[1]) || clean(ws[j + 1]) !== clean(iw[2])) continue;
      if (firstOk(j)) return line; // nothing to mend
      // The garbled letters must still look like the word ("ESCUE" ~ "Rescue"; "Xj\"OT" is not "With").
      const seen = ws.slice(0, j).join("").toLowerCase().replace(/[^a-z]/g, "");
      const word = iw[0].toLowerCase().replace(/[^a-z]/g, "");
      let shared = 0;
      for (let k = 0; k + 1 < seen.length; k++) if (word.includes(seen.slice(k, k + 2))) shared++;
      if (shared < 1) continue;
      return [iw[0].replace(/[,;:]$/, ""), ...ws.slice(j)].join(" ");
    }
  }
  return line;
}

// ---------------------------------------------------------------------------------------------
// 1. Parse each book.
const unknownShare = (text) => {
  const ws = (text.match(/[A-Za-z]+/g) ?? []).filter((w) => w.length > 1 && /^[a-z]/.test(w));
  return ws.length ? ws.filter((w) => !known(w)).length / ws.length : 0;
};

const books = [];
const openings = []; // first lines of the hymns read so far
for (const book of HYMNALS) {
  const [primary, ...others] = book.copies;
  const text = await readFile(join(SRC, `${primary}.txt`), "utf8").catch(() => {
    throw new Error(`${primary}.txt is missing: run npm run hymns:fetch first`);
  });
  const index = readIndex(text, book.layout);
  const raw = book.layout === "lds" ? splitLds(text) : splitGh(text, index);
  const voters = [];
  for (const id of [...others, ...(book.voters ?? [])]) voters.push(makeVoter(await readFile(join(SRC, `${id}.txt`), "utf8")));
  const hymns = [];
  for (const h of raw) {
    const { stanzas, author } = toStanzas(h.lines, book.layout, known);
    let st = finishStanzas(stanzas, h.meter, known, book.layout);
    if (!st.length) continue;
    if (book.layout === "gh") st[0].l[0] = mendOpening(sentenceCase(st[0].l[0], isName), h.n, index);
    hymns.push({ n: h.n, meter: h.meter, author, st });
    openings.push(st[0].l[0]);
  }
  books.push({ book, hymns, voters, index });
}

// ---------------------------------------------------------------------------------------------
// Word-level mending of misreadings these scans repeat (see also scripts/lib/hymn-fixes.mjs).

// Look-alike letter groups: what the OCR printed -> what the type says ("hoiv" -> "how", "stiU" -> "still").
// Groups of two or more letters are distinctive; a single swapped letter (e/o, c/e) is trusted only in a
// lowercase word of four letters or more whose mend is a frequent scripture word ("heme" -> "home").
const LOOKALIKE = [["iv", "w"], ["vv", "w"], ["VV", "W"], ["U", "ll"], ["tJi", "th"], ["tli", "th"], ["fh", "th"], ["ii", "u"], ["tii", "th"], ["rn", "m"], ["ffl", "h"], ["©", "e"]];
const SINGLE = [["e", "o"], ["o", "e"], ["c", "e"], ["e", "c"]];
const inScripture = (w, n) => (scripture.get(w) ?? 0) >= n;
function lookalike(tok) {
  const lw = tok.toLowerCase();
  if (lw.length < 3 || known(lw)) return null;
  const found = new Set();
  const tryAll = (table, min) => {
    for (const [from, to] of table)
      for (let i = tok.indexOf(from); i >= 0; i = tok.indexOf(from, i + 1)) {
        const c = tok.slice(0, i) + to + tok.slice(i + from.length);
        if (inScripture(c.toLowerCase(), min)) found.add(c);
      }
  };
  tryAll(LOOKALIKE, 3);
  if (!found.size && lw.length >= 4 && /^[a-z]+$/.test(tok)) tryAll(SINGLE, 20);
  return found.size === 1 ? [...found][0] : null;
}
// Words run together ("livingwater", "letussing", "athome"): split into common words, fewest pieces.
// Only lowercase tokens, and a two-piece split needs a short function word ("at home", "made thee"), since
// compounds such as "watchword", "nevermore" or "heartfelt" are real words the vocabulary may lack.
const GLUE = new Set(["a", "i", "o", "at", "to", "of", "in", "on", "my", "by", "is", "us", "we", "he", "be", "so", "and", "the", "thee", "thy", "his", "her", "our", "for", "let", "all", "who", "that"]);
function segment(tok) {
  if (tok.length < 6 || known(tok) || !/^[a-z]+$/.test(tok)) return null;
  const ok = (w) => (w.length >= 2 || GLUE.has(w)) && inScripture(w, 5);
  let best = null;
  const go = (at, parts) => {
    if (parts.length > 5 || (best && parts.length >= best.length)) return;
    if (at === tok.length) return void (best = parts);
    for (let e = tok.length; e > at; e--) if (ok(tok.slice(at, e))) go(e, [...parts, tok.slice(at, e)]);
  };
  go(0, []);
  if (!best || best.length < 2 || (best.length === 2 && !best.some((w) => GLUE.has(w)))) return null;
  return best.join(" ");
}
// Hymns in Scots dialect: their spellings ("oor", "sae", "ower") are not misreadings.
const SCOTS = new Set(["gh-404", "gh-417"]);
function mendWords(l) {
  return l
    .replace(/[:;.,]?\s*[\\|[\]jJlIf1/(]{1,3}\s*$/, (m) => (/^[:;]/.test(m) || /[\\[\]]/.test(m) ? "" : m)) // repeat signs ":\\", ":jj", ":["
    .replace(/(^|\s)[jJ]\(?:(?=\S)/g, "$1") // "j:More love"
    .replace(/(^|[\s“"‘(])(?:Til|ril|111|1\*11|Vl|lil|III)(?=\s)/g, "$1I'll")
    .replace(/(^|[\s“"‘(])(?:Tm|Ym|Fm)(?=\s)/g, "$1I'm")
    .replace(/(^|[\s“"‘(])Fve(?=\s)/g, "$1I've")
    .replace(/\btherell\b/g, "there'll")
    // A contraction the scan split: "we ll", "they ve", "you’ ve"; "ll sing" at a line's start is I'll.
    .replace(/\b(we|you|they|We|You|They)(?: |[’'] )(ll|ve|re)\b/g, (_, w, c, at, str) => `${w}${str.includes("’") ? "’" : "'"}${c}`)
    .replace(/^\(?ll (?=[a-z])/, (_, at, str) => (str.includes("’") ? "I’ll " : "I'll "))
    .replace(/(^|\s)01(?=\s)/g, "$1O I")
    .replace(/\b01d\b/g, "Old")
    .replace(/([a-z])[*^$<>»«\\%#~•■]+(?=[\s,.;:!?'’”"]|$)/g, "$1") // marks stuck to a word's end
    .replace(/([a-z])©/g, "$1e")
    .replace(/[A-Za-z][A-Za-z©]+/g, (tok, at, str) => {
      // Leave elisions and compounds alone: "pow'r", "thinkin'", "o'erreach", "trysting-place".
      if (/['’\-^\w]/.test(str[at - 1] ?? "") || /['’\-]/.test(str[at + tok.length] ?? "")) return tok;
      // "meetHim", "andSadness": a capital inside a word marks two words.
      const split = tok.match(/^([a-z]{2,})([A-Z][a-z]+)$/);
      if (split && inScripture(split[1], 3) && known(split[2].toLowerCase())) return `${split[1]} ${split[2]}`;
      return lookalike(tok) ?? segment(tok) ?? tok;
    })
    // A stanza number left inside a stanza: "31 sing" (3 I sing), "40 sing" (4 O sing), "2=When", "9 when".
    .replace(/^[2-9]1 (?=[a-z])/, "I ")
    .replace(/^[2-9]0 (?=[a-z])/, "O ")
    .replace(/^\d{1,2}\s*[=\-~—]*\s*(?=[A-Z“"‘'’])/, "")
    .replace(/^\d{1,2}\s+([a-z])/, (_, c) => c.toUpperCase())
    .replace(/^(?:II|Jj|JJ|j)[:.]\s*/, "") // a repeat sign at a line's start
    .replace(/\b1s\b/g, "is")
    .replace(/\bThro1(?=\s)/g, "Thro'")
    .replace(/([.!?])(?:'1|11)$/, "$1'")
    // A speck between a phrase's end and the next capital: "harmony. oO We all", "come; ie ’Twill".
    .replace(/([.,;:!?’”])\s+(\S{1,3})\s+(?=[A-Z‘“'’])/g, (m, p, t) => (isSpeckWord(t) ? `${p} ` : m))
    .replace(/^[^A-Za-z]*$/, "") // nothing left but marks or digits
    .replace(/\s{2,}/g, " ")
    .trim();
}
function isSpeckWord(t) {
  if (!/[A-Za-z]/.test(t)) return true;
  if (/^[a-z]+[A-Z]/.test(t)) return true; // "oO", "dD"
  const w = t.toLowerCase();
  return /^[a-z]{1,3}$/.test(t) && !["a", "i", "o", "oh", "ah", "lo"].includes(w) && !known(w);
}

// Heading lines the parser let into a hymn's text: the tune reference ("Psalmody No. 210", misread as
// "Pslalmody", "Bealmody", "Pgalmody"), "Tune: ‘GOD SAVE THE QUEEN.’", "By Permission".
// After the hand fixes, a comma read as a period is mended too: "O happy souls. who pray".
const PSALMODY = /^\W{0,3}[A-Z]?\s?[PBR][a-z]{0,3}[lI1]?m[oa]dy\.?\s+No\b\.?\s*\d*\S*\s*/;
function headNoise(l) {
  if (/^(?:Tune:|By Permission\b)/.test(l)) return "";
  const m = l.match(PSALMODY);
  if (!m) return l;
  const rest = l.slice(m[0].length).replace(/^(?:[a-z]{1,2}\s+)?/, "");
  return /[A-Za-z]{3,}/.test(rest) && /^[A-Z“"‘'’]/.test(rest) ? rest : "";
}

// 2. Votes, then the OCR repair, over each hymn's text.
const before = [];
const after = [];
const ocrFreq = new Map();
const capFreq = new Map();
for (const { hymns } of books)
  for (const h of hymns)
    for (const s of h.st)
      for (const l of s.l)
        for (const w of l.match(/[A-Za-z]+/g) ?? []) {
          if (/^[a-z]/.test(w)) ocrFreq.set(w, (ocrFreq.get(w) ?? 0) + 1);
          else capFreq.set(w, (capFreq.get(w) ?? 0) + 1);
        }
const { repair } = makeRepairer({ headwords, scripture, names, ocrFreq, capFreq, lemmas: lemmaCandidates });
// A hymn whose heading the scan lost was run into the one before it; a fix with `text` for a number
// the parser never found gives it back its own place (the host's fix `cut`s it away).
for (const { book, hymns } of books) {
  for (const id of Object.keys(HYMN_FIXES)) {
    const [b, n] = [id.slice(0, id.indexOf("-")), Number(id.slice(id.indexOf("-") + 1))];
    if (b === book.id && HYMN_FIXES[id].text && !hymns.some((h) => h.n === n)) hymns.push({ n, st: [] });
  }
  hymns.sort((x, y) => x.n - y.n);
}
let voted = 0;
for (const { book, hymns, voters } of books)
  for (const h of hymns) {
    const hid = `${book.id}-${h.n}`;
    const text = h.st.map((s) => s.l.join("\n")).join("\n\n");
    before.push(text);
    const ideas = suggest(text, voters, known);
    voted += ideas.length;
    const fixed = applySuggestions(text, ideas);
    const blocks = fixed.split("\n\n");
    h.st = h.st.map((s, i) => ({ ...s, l: (blocks[i] ?? "").split("\n").map((l) => (SCOTS.has(hid) ? tidy(repair(l)) : mendWords(tidy(repair(l))))) }));
    applyFixes(h, hid);
    after.push(h.st.map((s) => s.l.join("\n")).join("\n\n"));
  }

/** Hand corrections (scripts/lib/hymn-fixes.mjs), then drop lines and stanzas left empty. */
function applyFixes(h, hid) {
  const fix = HYMN_FIXES[hid];
  if (fix) {
    // A whole hymn retyped from the clean scan where the columns were cut across: stanzas split by a
    // blank line, the refrain marked "Refrain:".
    if (fix.text) h.st = fix.text.trim().split(/\n\s*\n/).map((p) => ({ l: p.split("\n").map((l) => l.trim()) }));
    for (const [from, to] of fix.r ?? []) {
      if (from.startsWith("=")) {
        const where = h.st.flatMap((s, si) => s.l.map((l, li) => [si, li, l])).filter(([, , l]) => l === from.slice(1));
        if (where.length === 1) h.st[where[0][0]].l[where[0][1]] = to ?? "";
        else console.warn(`hymn fix ${hid}: line "${from.slice(1)}" found ${where.length} times`);
        continue;
      }
      const where = h.st.flatMap((s, si) => s.l.map((l, li) => [si, li, l])).filter(([, , l]) => l.includes(from));
      const text = h.st.map((s) => s.l.join("\n")).join("\n\n");
      if (to === null) {
        if (where.length !== 1) { console.warn(`hymn fix ${hid}: line "${from}" found ${where.length} times`); continue; }
        h.st[where[0][0]].l[where[0][1]] = "";
      } else if (text.split(from).length === 2) {
        const si = h.st.findIndex((s) => s.l.join("\n").includes(from));
        // A "\n\n" in the fix splits two stanzas the scan ran together.
        const parts = h.st[si].l.join("\n").replace(from, () => to).split("\n\n");
        h.st.splice(si, 1, ...parts.map((p, k) => ({ ...h.st[si], ...(k ? { cho: undefined } : {}), l: p.split("\n") })));
        if (parts.length > 1 && h.st.every((s) => s.n || s.cho)) { let n = 0; for (const s of h.st) if (!s.cho) s.n = ++n; }
      } else console.warn(`hymn fix ${hid}: "${from}" found ${text.split(from).length - 1} times`);
    }
    // The next hymn, run in where its heading was lost: everything from its first line on goes (it has
    // its own entry, with `text`).
    if (fix.cut) {
      const si = h.st.findIndex((st) => st.l.some((l) => l.includes(fix.cut)));
      if (si < 0) console.warn(`hymn fix ${hid}: cut "${fix.cut}" not found`);
      else {
        const li = h.st[si].l.findIndex((l) => l.includes(fix.cut));
        h.st = [...h.st.slice(0, si), ...(li ? [{ ...h.st[si], l: h.st[si].l.slice(0, li) }] : [])];
      }
    }
    if (h.st.some((st) => st.l[0] === "Refrain:") || fix.text) {
      for (const st of h.st) if (st.l[0] === "Refrain:") { st.l = st.l.slice(1); st.cho = true; }
      let n = 0;
      h.st = h.st.map((st) => (st.cho ? { l: st.l, cho: true } : { ...st, cho: undefined, n: ++n }));
    }
    if (fix.a !== undefined) h.author = fix.a || undefined;
  }
  h.st = h.st.map((s) => ({ ...s, l: s.l.map((l) => headNoise(l).replace(/([a-z])\. (?=[a-z])/g, "$1, ")).filter((l) => l.trim()) })).filter((s) => s.l.length);
}
for (const id of Object.keys(HYMN_FIXES)) {
  const [b, n] = [id.slice(0, id.indexOf("-")), Number(id.slice(id.indexOf("-") + 1))];
  if (!books.some(({ book, hymns }) => book.id === b && hymns.some((h) => h.n === n))) console.warn(`hymn fix for unknown hymn ${id}`);
}

function tidy(l) {
  return l
    .replace(/[{}]/g, "")
    // A stanza number the parser missed ("1 ’Twas", "1.The", "10 happy home" for "1 O happy home").
    .replace(/^1\s?0\s(?=[a-z])/, "O ")
    .replace(/^\d{1,2}\.?\s*(?=["“'‘’]|[A-Z][a-z’' ])/, "")
    .replace(/^[’'‘]\s+(?=[A-Z])/, "")
    .replace(/(\w[.,!?;:]?)1[*'"]/g, "$1”") // OCR of a closing quotation mark
    // Classic misreadings in these scans: "1" and "l" for I, "0" for O, "Pll" for I'll.
    .replace(/(^|[\s,;:!?“"‘(])[1l](?=\s+[a-z])/g, "$1I")
    .replace(/(^|[\s“"‘(])0(?=[\s,!])/g, "$1O")
    .replace(/\bPll\b/g, "I'll")
    .replace(/\blam\b/g, "I am")
    .replace(/(^|\s)[*•■»«^~\\/<>%©®]+(?=\s|$)/g, "$1") // marks standing alone
    .replace(/(\w)\s+'\s?s\b/g, "$1's")
    .replace(/' ' /g, "“")
    .replace(/\s+([,;:.!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// Authors: a garbled one-off ("PrP Pra") is read as the frequent author it resembles ("P. P. Pratt").
const authorCount = new Map();
for (const { hymns } of books) for (const h of hymns) if (h.author) authorCount.set(h.author, (authorCount.get(h.author) ?? 0) + 1);
const frequent = [...authorCount].filter(([, c]) => c >= 2).map(([a]) => a);
const squash = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
for (const { hymns } of books)
  for (const h of hymns) {
    if (!h.author || authorCount.get(h.author) >= 2) continue;
    let best = null;
    for (const a of frequent) {
      const sc = similarity(squash(h.author), squash(a));
      if (sc >= 0.7 && (!best || sc > best.sc)) best = { a, sc };
    }
    if (best) h.author = best.a;
    h.author = h.author.replace(/’/g, "'");
  }

// ---------------------------------------------------------------------------------------------
// 3. Links to verses.
const N = corpus.verses.length;
const df = new Map();
for (const v of corpus.verses) for (const w of new Set(v.tokens)) df.set(w, (df.get(w) ?? 0) + 1);
const idf = (w) => Math.log(N / (df.get(w) ?? 1));

const all = []; // { id, bookId, h }
for (const { book, hymns } of books) for (const h of hymns) all.push({ id: `${book.id}-${h.n}`, bookId: book.id, h });

// q: quotations. Four-word runs of each stanza, looked up in every verse.
const GRAM = 4;
const gramMap = new Map(); // gram -> [{ hi, si, pos }]
const stanzaTokens = all.map((x) => x.h.st.map((s) => tokenize(s.l.join(" "))));
stanzaTokens.forEach((sts, hi) =>
  sts.forEach((toks, si) => {
    for (let p = 0; p + GRAM <= toks.length; p++) {
      const g = toks.slice(p, p + GRAM);
      if (g.filter(isContentWord).length < 2) continue;
      const k = g.join(" ");
      const list = gramMap.get(k) ?? [];
      list.push({ hi, si, pos: p });
      gramMap.set(k, list);
    }
  }),
);
const gramVerses = new Map(); // gram -> verse ids
for (const v of corpus.verses)
  for (let p = 0; p + GRAM <= v.tokens.length; p++) {
    const k = v.tokens.slice(p, p + GRAM).join(" ");
    if (!gramMap.has(k)) continue;
    const list = gramVerses.get(k) ?? [];
    if (list.length <= 40) list.push(v.id);
    gramVerses.set(k, list);
  }
const quotes = new Map(); // `${hi}:${si}:${vid}` -> Set of hymn token positions
for (const [k, vids] of gramVerses) {
  if (vids.length > 25) continue; // a stock phrase ("and the lord said"), not a pointer to a passage
  for (const { hi, si, pos } of gramMap.get(k))
    for (const vid of new Set(vids)) {
      const key = `${hi}:${si}:${vid}`;
      const set = quotes.get(key) ?? new Set();
      for (let i = pos; i < pos + GRAM; i++) set.add(i);
      quotes.set(key, set);
    }
}
const links = all.map(() => ({ q: [], a: [], m: [] }));
for (const [key, set] of quotes) {
  const [hi, si, vid] = key.split(":").map(Number);
  const toks = stanzaTokens[hi][si];
  const pos = [...set].sort((a, b) => a - b);
  const content = pos.filter((p) => isContentWord(toks[p]));
  if (content.length < 2) continue;
  // The shared words as one or more runs, for display ("my redeemer lives").
  const runs = [];
  for (const p of pos) {
    const last = runs[runs.length - 1];
    if (last && p === last[last.length - 1] + 1) last.push(p);
    else runs.push([p]);
  }
  const phrase = runs.map((r) => r.map((p) => toks[p]).join(" ")).join(" … ");
  links[hi].q.push([vid, si, phrase, content.reduce((s, p) => s + idf(toks[p]), 0)]);
}
// Keep a hymn's best few quotations of each passage: a run found in several verses of one chapter is
// listed at each, but the same phrase in 25 places is noise.
for (const l of links) {
  const byPhrase = new Map();
  for (const q of l.q) byPhrase.set(q[2], [...(byPhrase.get(q[2]) ?? []), q]);
  // A bare four-word run found in several verses is a turn of phrase, not a pointer to a passage.
  l.q = [...byPhrase.values()].flatMap((qs) => (qs.length > 6 || (qs.length > 3 && qs[0][2].split(" ").length <= 4) ? [] : qs));
  // A verse once per hymn (a refrain repeats the same words in several stanzas).
  const seen = new Set();
  l.q = l.q.filter((q) => !seen.has(q[0]) && seen.add(q[0]));
  l.q.sort((x, y) => y[3] - x[3]);
  l.q = l.q.slice(0, 40);
}

// a: allusions. idf-weighted cosine over rare content words (fewer than RARE verses use them).
const RARE = 1500;
const VERY_RARE = 200; // at least one shared word this rare
const postings = new Map(); // word -> verse ids (only words some hymn uses)
const hymnWords = new Set(stanzaTokens.flat(2).filter((w) => isContentWord(w) && (df.get(w) ?? 0) > 0 && df.get(w) < RARE));
for (const v of corpus.verses)
  for (const w of new Set(v.tokens))
    if (hymnWords.has(w)) {
      const list = postings.get(w) ?? [];
      list.push(v.id);
      postings.set(w, list);
    }
const verseNorm = new Float64Array(N);
for (const v of corpus.verses) {
  let s = 0;
  for (const w of new Set(v.tokens)) if (isContentWord(w) && (df.get(w) ?? RARE) < RARE) s += idf(w) ** 2;
  verseNorm[v.id] = Math.sqrt(s);
}
stanzaTokens.forEach((sts, hi) =>
  sts.forEach((toks, si) => {
    const ws = [...new Set(toks)].filter((w) => postings.has(w));
    if (ws.length < 3) return;
    const norm = Math.sqrt(ws.reduce((s, w) => s + idf(w) ** 2, 0));
    const score = new Map();
    const shared = new Map();
    const rare = new Set();
    for (const w of ws)
      for (const vid of postings.get(w)) {
        score.set(vid, (score.get(vid) ?? 0) + idf(w) ** 2);
        shared.set(vid, (shared.get(vid) ?? 0) + 1);
        if (df.get(w) < VERY_RARE) rare.add(vid);
      }
    const top = [];
    for (const [vid, s] of score) {
      if (shared.get(vid) < 3 || !rare.has(vid)) continue;
      const cos = s / (norm * verseNorm[vid]);
      if (cos >= 0.3) top.push([vid, si, Math.round(cos * 100) / 100]);
    }
    top.sort((x, y) => y[2] - x[2]);
    links[hi].a.push(...top.slice(0, 3));
  }),
);

// m: meaning. Each hymn's text embedded with the search model; its nearest verses.
if (!NO_MEANING) {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.localModelPath = join(root, "public/models") + "/";
  env.allowRemoteModels = false;
  const meta = JSON.parse(await readFile(join(root, "public/embeddings/meta.json"), "utf8"));
  const vecs = new Int8Array((await readFile(join(root, "public/embeddings/verses.i8"))).buffer);
  const embed = await pipeline("feature-extraction", meta.model, { dtype: "q8" });
  const D = meta.dims;
  for (let hi = 0; hi < all.length; hi++) {
    // Stanza by stanza (the model reads ~256 words at most), averaged.
    const out = await embed(all[hi].h.st.map((s) => s.l.join(" ")), { pooling: "mean", normalize: true });
    const q = new Float32Array(D);
    for (let r = 0; r < out.dims[0]; r++) for (let d = 0; d < D; d++) q[d] += out.data[r * D + d];
    const qn = Math.hypot(...q);
    for (let d = 0; d < D; d++) q[d] /= qn;
    const best = [];
    for (let v = 0; v < meta.count; v++) {
      let s = 0;
      const o = v * D;
      for (let d = 0; d < D; d++) s += q[d] * vecs[o + d];
      s *= meta.scale;
      if (best.length < 5 || s > best[best.length - 1][1]) {
        best.push([v, s]);
        best.sort((x, y) => y[1] - x[1]);
        if (best.length > 5) best.pop();
      }
    }
    links[hi].m = best.filter(([, s]) => s >= 0.55).map(([v, s]) => [v, Math.round(s * 100) / 100]);
  }
}

// ---------------------------------------------------------------------------------------------
// 4. Write.
const title = (h) =>
  h.st[0].l[0]
    // A first line that opens with a quotation ("Call them in,"—the poor) is known by the quoted words.
    .replace(/^["“]([^"”]{6,}?)["”].*$/, "$1")
    .replace(/[,;:.!?—–-]+$/, "")
    .replace(/^["'‘“]+|["'’”]+$/g, "")
    .trim();
await rm(OUT, { recursive: true, force: true });
const index = { books: [], hymns: [] };
for (const { book } of books)
  index.books.push({
    id: book.id,
    title: book.title,
    year: book.year,
    edition: book.edition,
    publisher: book.publisher,
    tradition: book.tradition,
    scan: `https://archive.org/details/${book.copies[0]}`,
  });
const verseMap = new Map();
for (let hi = 0; hi < all.length; hi++) {
  const { id, bookId, h } = all[hi];
  const b = books.find((x) => x.book.id === bookId);
  const t = title(h);
  // Another title from the book's index (Gospel Hymns index a song by its refrain, "Almost persuaded").
  // The LDS index's OCR pairs lines with the wrong numbers too often to use.
  const alt = b.book.layout === "gh" ? b.index.get(h.n) : undefined;
  const other = alt && similarity(squash(alt).slice(0, 20), squash(t).slice(0, 20)) < 0.6 ? alt.replace(/[\s.…]+$/, "") : "";
  index.hymns.push([id, t, bookId, h.n, h.author ?? "", other]);
  const l = links[hi];
  const doc = {
    id,
    b: bookId,
    n: h.n,
    t,
    ...(h.author ? { a: h.author } : {}),
    ...(h.meter ? { m: h.meter } : {}),
    s: h.st,
    q: l.q.map(([v, si, phrase]) => [v, si, phrase]),
    al: l.a,
    sim: l.m,
  };
  await mkdir(join(OUT, bookId), { recursive: true });
  await writeFile(join(OUT, bookId, `${h.n}.json`), JSON.stringify(doc));
  // Reverse index, strongest kind per verse: 0 quotation, 1 allusion, 2 meaning.
  const add = (v, kind) => {
    const list = verseMap.get(v) ?? [];
    const had = list.find((x) => x[0] === hi);
    if (!had) list.push([hi, kind]);
    else had[1] = Math.min(had[1], kind);
    verseMap.set(v, list);
  };
  for (const [v] of l.q) add(v, 0);
  for (const [v] of l.a) add(v, 1);
  for (const [v] of l.m) add(v, 2);
}
await writeFile(join(OUT, "index.json"), JSON.stringify(index));
await writeFile(join(OUT, "verses.json"), JSON.stringify(Object.fromEntries([...verseMap].sort((a, b) => a[0] - b[0]))));

// words.json: each hymnal's vocabulary beside the scriptures' (the "Words of the hymns" insight).
// Theme rates use the same word families as the theme profiles (src/lib/themes.ts); favorite words are
// content words a hymnal uses far more than the scriptures do (G²), kept only if the scriptures or
// Webster's know the word, so an OCR slip can't top the list.
// Verse's shortened spellings ("o'er", "'tis", "thro'") and the printer's "etc." aren't vocabulary.
const POETIC = new Set(["tis", "twas", "oer", "thro", "tho", "etc", "eer", "neer"]);
const per10k = (counts, total, words) => Math.round((words.reduce((s, w) => s + (counts.get(w) ?? 0), 0) / total) * 1e5) / 10;
const themeRates = (counts, total) => Object.fromEntries(THEMES.map((t) => [t.id, per10k(counts, total, t.words)]));
const scriptureCounts = new Map();
const volCounts = new Map(); // vol -> { counts, total }
for (const v of corpus.verses) {
  const vol = corpus.books[v.book].v;
  const vc = volCounts.get(vol) ?? { counts: new Map(), total: 0 };
  volCounts.set(vol, vc);
  for (const w of v.tokens) {
    scriptureCounts.set(w, (scriptureCounts.get(w) ?? 0) + 1);
    vc.counts.set(w, (vc.counts.get(w) ?? 0) + 1);
    vc.total++;
  }
}
const scriptureTotal = corpus.verses.reduce((s, v) => s + v.tokens.length, 0);
const wordsOut = { scripture: { words: scriptureTotal, themes: themeRates(scriptureCounts, scriptureTotal), volumes: {} }, books: {} };
for (const [vol, { counts, total }] of volCounts) wordsOut.scripture.volumes[vol] = { words: total, themes: themeRates(counts, total) };
for (const { book, hymns } of books) {
  const { counts, total } = countWords(hymns.flatMap((h) => h.st.map((s) => s.l.join(" "))));
  const fav = [];
  for (const [w, a] of counts) {
    if (a < 8 || w.length < 3 || !isContentWord(w) || POETIC.has(w) || w.includes("'") || !(scripture.has(w) || headwords.has(w))) continue;
    const b = scriptureCounts.get(w) ?? 0;
    const g = keyness(a, total, b, scriptureTotal);
    if (g > 10.83) fav.push([w, a, b, Math.round(g)]);
  }
  fav.sort((x, y) => y[3] - x[3]);
  wordsOut.books[book.id] = { hymns: hymns.length, words: total, themes: themeRates(counts, total), favorites: fav.slice(0, 60) };
}
await writeFile(join(OUT, "words.json"), JSON.stringify(wordsOut));

// ---------------------------------------------------------------------------------------------
// 5. Report and spot checks.
const share = (texts) => (100 * texts.reduce((s, t) => s + unknownShare(t), 0)) / texts.length;
console.log(`hymns: ${books.map(({ book, hymns }) => `${book.id} ${hymns.length}`).join(", ")}`);
console.log(`unrecognized words: ${share(before).toFixed(2)}% before votes and repair, ${share(after).toFixed(2)}% after (${voted} words voted)`);
console.log(`links: ${links.reduce((s, l) => s + l.q.length, 0)} quotations, ${links.reduce((s, l) => s + l.a.length, 0)} allusions, ${links.reduce((s, l) => s + l.m.length, 0)} by meaning; ${verseMap.size} verses have a hymn`);
const ref = (vid) => {
  const v = corpus.verses[vid];
  return `${corpus.books[v.book].t} ${v.chapter}:${v.verse}`;
};
for (const probe of ["redeemer of israel", "spirit of god like a fire", "how firm a foundation", "come, come, ye saints", "rock of ages", "i know that my redeemer"]) {
  const hi = index.hymns.findIndex((x) => x[1].toLowerCase().includes(probe));
  if (hi < 0) {
    console.log(`  ${probe}: not found`);
    continue;
  }
  const l = links[hi];
  console.log(`  ${index.hymns[hi][0]} "${index.hymns[hi][1]}": q ${l.q.slice(0, 4).map((q) => `${ref(q[0])} "${q[2]}"`).join("; ")} | a ${l.a.slice(0, 3).map((a) => ref(a[0])).join(", ")} | m ${l.m.slice(0, 3).map((m) => ref(m[0])).join(", ")}`);
}
