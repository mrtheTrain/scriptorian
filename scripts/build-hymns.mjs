// Builds the hymn set from the public-domain hymnals in scripts/lib/hymnals.mjs (OCR text from
// `npm run hymns:fetch`, in data/raw/hymns/), and links every hymn to the verses it quotes or draws
// on. Run after data:build, stats:build, embed:build and dict:build. Shapes: src/lib/hymns.ts.
//
// Output (committed):
//   public/hymns/index.json        books, and every hymn [id, title, book, number, author, other title]
//   public/hymns/<book>/<n>.json   one hymn: stanzas, and its links to verses
//   public/hymns/verses.json       verse id -> [hymn position in index, kind][] (the verse panel's list)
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
import { makeVoter, suggest, applySuggestions } from "./lib/hymns-vote.mjs";
import { makeRepairer } from "./lib/ocr-repair.mjs";
import { lemmaCandidates } from "./lib/words.mjs";
import { loadCorpus } from "./insights/corpus.mjs";
import { tokenize, isContentWord } from "../src/lib/textstats.ts";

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
let voted = 0;
for (const { hymns, voters } of books)
  for (const h of hymns) {
    const text = h.st.map((s) => s.l.join("\n")).join("\n\n");
    before.push(text);
    const ideas = suggest(text, voters, known);
    voted += ideas.length;
    const fixed = applySuggestions(text, ideas);
    const blocks = fixed.split("\n\n");
    h.st = h.st.map((s, i) => ({ ...s, l: (blocks[i] ?? "").split("\n").map((l) => tidy(repair(l))) }));
    after.push(h.st.map((s) => s.l.join("\n")).join("\n\n"));
  }

function tidy(l) {
  return l
    .replace(/[{}]/g, "")
    // A stanza number the parser missed ("1 ’Twas", "1.The", "10 happy home" for "1 O happy home").
    .replace(/^1\s?0\s(?=[a-z])/, "O ")
    .replace(/^\d{1,2}\.?\s*(?=["“'‘’]|[A-Z][a-z’' ])/, "")
    .replace(/^[’'‘]\s+(?=[A-Z])/, "")
    .replace(/(\w[.,!?;:]?)1[*'"]/g, "$1”") // OCR of a closing quotation mark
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
