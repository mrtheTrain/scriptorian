// Builds Easton's Bible Dictionary articles for the names in our own name list, from the OCR text
// of the 1893 first edition (data/raw/easton/, from `npm run easton:fetch`). Public domain.
//
// Only articles on people, places and peoples are kept, and only for names that the scriptures
// themselves use (public/insights/names.json, so run `npm run insights:build` first): Easton's
// topical articles carry a 19th-century Protestant point of view and are not what readers come
// to a name for. Output: public/easton/<first letter>.json, `{ key: [{ h, m?, p[] }] }` where
// key is the lowercase name ("abraham"), h the headword as printed without stress marks, m the
// meaning Easton gives for the name, and p the paragraphs. Shapes must match src/lib/easton.ts.
//
// The scan is two columns per page; the OCR text has running heads, page numbers and picture
// captions between them. Entries are recognized as paragraphs that open with a headword and "—"
// or ",", and are kept in alphabetical order (a candidate that breaks the order is text inside an
// article, not a new entry). A headword the OCR damaged ("Aharon" for "Aaron") is matched to the
// name one letter away that fits the alphabetical order.
import { readFile, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readdirSync } from "node:fs";
import { RAW_DIR, OUT_DIR } from "./volumes.mjs";
import { makeRepairer } from "./lib/ocr-repair.mjs";
import { lemmaCandidates } from "./lib/words.mjs";

const SRC = join(RAW_DIR, "easton", "illustratedbible00east.txt");
const OUT = "public/easton";

const raw = await readFile(SRC, "utf8").catch(() => {
  throw new Error(`${SRC} is missing: run npm run easton:fetch first`);
});
const names = JSON.parse(await readFile("public/insights/names.json", "utf8"));

// Names the scriptures use, by their bare form ("Nephi (son of Lehi)" -> "nephi", "King Benjamin" -> "benjamin").
// Hyphens dropped: the KJV writes "Beth-lehem", Easton "Bethlehem".
const bare = (label) => label.replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "").toLowerCase().replace(/-/g, "");
// Easton covers the Bible only, so only names the Bible uses are matched (verse ids below the end
// of the New Testament; Book of Mormon names like "Amaron" would compete with "Aaron").
const layout = JSON.parse(await readFile("public/stats/layout.json", "utf8"));
const bibleEnd = layout.books.filter((b) => b.v === "ot" || b.v === "nt").reduce((a, b) => a + b.c.reduce((x, y) => x + y, 0), 0);
const nameKeys = new Set(names.nodes.filter((n) => n[3].some((v) => v < bibleEnd)).map((n) => bare(n[0])));
// The scriptures' own words (lowercase counts, and words only ever written capitalized: names).
const scripture = new Map();
const capOnly = new Map();
for (const vol of readdirSync(OUT_DIR).filter((d) => !d.includes(".")))
  for (const f of readdirSync(join(OUT_DIR, vol))) {
    const book = JSON.parse(await readFile(join(OUT_DIR, vol, f), "utf8"));
    for (const ch of book.chapters)
      for (const v of ch.verses)
        for (const w of v.match(/[A-Za-z]+/g) ?? []) {
          const lw = w.toLowerCase();
          if (/^[a-z]/.test(w)) scripture.set(lw, (scripture.get(lw) ?? 0) + 1);
          else capOnly.set(lw, (capOnly.get(lw) ?? 0) + 1);
        }
  }
const scriptureNames = new Set([...capOnly.keys()].filter((w) => !scripture.has(w)));
// The 1828 dictionary's headwords.
const headwords = new Set();
for (const f of readdirSync("public/dictionary"))
  if (/^[a-z_]{2}\.json$/.test(f)) for (const k of Object.keys(JSON.parse(await readFile(join("public/dictionary", f), "utf8")))) headwords.add(k);
// Words the text should contain.
const vocab = new Set([...scripture.keys(), ...headwords, ...nameKeys, ...scriptureNames]);

// ---------------------------------------------------------------------------------------------
// 1. Lines of the dictionary proper, without page furniture.
const all = raw.split(/\r?\n/);
const start = all.findIndex((l) => /^Aharon,|^Aa['^`’]*ron\b/.test(l.trim()));
const end = all.findIndex((l, i) => i > start && /^APPENDIX\.?\s*$/.test(l.trim()));
if (start < 0 || end < 0) throw new Error("Could not find the first entry or the appendix in the OCR text");
const lines = all.slice(start, end).map((l) => l.replace(/\s+/g, " ").trim());
const furniture = (l) => {
  if (!l) return false;
  if (/^[\d\s.,'"*-]+$/.test(l)) return true; // page numbers and specks
  const letters = l.replace(/[^A-Za-z]/g, "");
  const caps = l.replace(/[^A-Z]/g, "").length;
  // Running heads ("ABRAM"), picture captions ("GROUP OF ROMAN STANDARDS.") are set in capitals.
  return letters.length >= 3 && caps / letters.length > 0.6;
};

// A headword the OCR damaged, read back as one of our names: look-alike letter groups
// ("Abiin''elecli" -> "abimelech", "Beth''lehein" -> "bethlehem", "Mosses" -> "moses"), then one
// more slip at most, among the names that sort between the neighbouring entries. A headword that
// is itself a scripture word ("Zior") is a real name we just don't list, not a misreading.
const SUBS = [["iin", "im"], ["in", "m"], ["rn", "m"], ["cli", "ch"], ["li", "h"], ["tli", "th"], ["ii", "u"], ["ii", "n"], ["ss", "s"], ["c", "e"], ["e", "c"], ["h", "b"], ["b", "h"], ["l", "i"], ["i", "l"], ["t", "l"], ["to", "b"], ["o", "a"], ["n", "u"], ["u", "n"]];
function variants(key) {
  let set = new Set([key]);
  for (let depth = 0; depth < 2; depth++) {
    const next = new Set(set);
    for (const v of set)
      for (const [from, to] of SUBS)
        for (let i = v.indexOf(from); i >= 0; i = v.indexOf(from, i + 1)) next.add(v.slice(0, i) + to + v.slice(i + from.length));
    set = next;
  }
  return set;
}
const oneEdit = (a, b) => {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
    return d === 1;
  }
  const [x, y] = a.length < b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < x.length && x[i] === y[i]) i++;
  return x.slice(i) === y.slice(i + 1);
};
let sortedNames = null;
function nameFor(key, lo, hi) {
  if (key.length < 3 || vocab.has(key)) return null;
  sortedNames ??= [...nameKeys].sort();
  const vs = variants(key);
  const inRange = sortedNames.filter((n) => n >= lo.slice(0, 2) && n <= hi + "~" && n[0] === key[0]);
  // Simplest explanation first: a look-alike group, then one slip, then both.
  for (const test of [(n) => vs.has(n), (n) => oneEdit(key, n), (n) => [...vs].some((v) => oneEdit(v, n))]) {
    const hits = inRange.filter(test);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// 2. Entry candidates: a paragraph opening with a headword.
const HEAD = /^([A-Z][A-Za-z^'`’"]*(?:-[A-Za-z^'`’"]+)*)\s?(—|,|\.(?=\s+[A-Z]))\s*/;
const clean = (h) => h.replace(/[\^'`’"]/g, "");
const keyOf = (h) => clean(h).toLowerCase().replace(/-/g, "");
const candidates = [];
let blank = true;
for (let i = 0; i < lines.length; i++) {
  const l = lines[i];
  if (!l || furniture(l)) {
    if (!l) blank = true;
    continue;
  }
  const m = l.match(HEAD);
  if (blank && m && !/'s$/.test(clean(m[1]).toLowerCase() + (m[1].endsWith("'s") ? "'s" : "")) && !m[1].endsWith("'s")) {
    // A plain "Name," paragraph is often a sentence inside an article ("Aaron, as high priest…");
    // a stress mark or a "—" marks Easton's headword style.
    const marked = /[\^'`’]/.test(m[1]) || m[2] === "—";
    if (marked || keyOf(m[1]).length >= 3) candidates.push({ line: i, head: m[1], key: keyOf(m[1]), marked });
  }
  blank = false;
}

// Keep the longest run of candidates in alphabetical order (patience sorting).
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function longestOrdered(list) {
  const tails = [], prev = new Array(list.length).fill(-1), tailIdx = [];
  list.forEach((c, i) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cmp(tails[mid], c.key.slice(0, 2)) <= 0) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = c.key.slice(0, 2);
    tailIdx[lo] = i;
    prev[i] = lo > 0 ? tailIdx[lo - 1] : -1;
  });
  const out = [];
  for (let i = tailIdx[tails.length - 1]; i >= 0; i = prev[i]) out.push(list[i]);
  return out.reverse();
}
// Unmarked candidates ("Aaron, the eldest son…", "Moses. On the invitation…") start an entry
// only where they fit the order among the marked ones and read as one of our names.
const entries = longestOrdered(candidates.filter((c) => c.marked));
const startSet = new Set(entries.map((c) => c.line));
for (const c of candidates.filter((c) => !c.marked)) {
  const after = entries.findIndex((e) => e.line > c.line);
  const before = after < 0 ? entries[entries.length - 1] : entries[after - 1];
  const next = after < 0 ? null : entries[after];
  // Judge the order by the name it reads as ("Aharon" sorts as "aaron").
  const eff = nameKeys.has(c.key) ? c.key : nameFor(c.key, "", "~");
  if (!eff) continue;
  if (before && cmp(before.key.slice(0, 2), eff.slice(0, 2)) > 0) continue;
  if (next && cmp(eff.slice(0, 2), next.key.slice(0, 2)) > 0) continue;
  startSet.add(c.line);
}
const starts = candidates.filter((c) => startSet.has(c.line)).sort((a, b) => a.line - b.line);

// ---------------------------------------------------------------------------------------------
// 3. Entry text -> paragraphs.
function paragraphs(from, to) {
  const out = [];
  let cur = "";
  let gap = false;
  for (let i = from; i < to; i++) {
    const l = lines[i];
    if (!l) {
      gap = true;
      continue;
    }
    if (furniture(l)) continue;
    // A gap ends the paragraph only when the text so far is finished and the next line opens one:
    // page and column breaks fall mid-sentence.
    if (gap && cur && /[.;:)"!?]$/.test(cur) && /^(?:[A-Z(“"]|\(\d)/.test(l)) {
      out.push(cur);
      cur = "";
    }
    gap = false;
    if (!cur) cur = l;
    else if (/[a-z]-$/.test(cur)) {
      // Join a word broken across lines; keep the hyphen of a real compound ("Beer-sheba").
      const head = cur.match(/([A-Za-z]+)-$/)[1];
      const tail = l.match(/^[A-Za-z]+/)?.[0] ?? "";
      const joined = (head + tail).toLowerCase();
      cur = vocab.has(joined) || !(vocab.has(head.toLowerCase()) && vocab.has(tail.toLowerCase())) ? cur.slice(0, -1) + l : cur + l;
    } else cur += " " + l;
  }
  if (cur) out.push(cur);
  return out.map(tidy).filter((p) => p.length > 1);
}
const tidy = (p) =>
  p
    .replace(/\s+([,;:.)])/g, "$1")
    .replace(/(\d)\s*:\s*(\d)/g, "$1:$2") // "Gen. 21 : 22" -> "Gen. 21:22"
    .replace(/\(\s+/g, "(")
    .replace(/ ' ' /g, ' "')
    .replace(/\s{2,}/g, " ")
    .trim();

// OCR repair of the article text, with the rules built for Webster (scripts/lib/ocr-repair.mjs):
// classic misreadings ("tlie"), one-letter slips in one-off words; recurring words never change.
const ocrFreq = new Map();
const capFreq = new Map();
for (const l of lines)
  for (const w of l.match(/[A-Za-z^]+/g) ?? []) {
    if (/^[a-z]/.test(w)) ocrFreq.set(w, (ocrFreq.get(w) ?? 0) + 1);
    else capFreq.set(w, (capFreq.get(w) ?? 0) + 1);
  }
const { repair, fixes } = makeRepairer({ headwords, scripture, names: scriptureNames, ocrFreq, capFreq, lemmas: lemmaCandidates });

// Proper display form of each name key, from the scripture text's own spelling.
const display = new Map();
for (const n of names.nodes) {
  const label = n[0].replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "");
  if (!display.has(bare(n[0]))) display.set(bare(n[0]), label);
}
// Articles on a book or a language ("Isaiah, The Book of", "Canaan, The language of") are not about the name.
const NOT_ABOUT_NAME = /^(?:The\s+)?(?:Books?|Language|Gospel|(?:First|Second|Third)\s+Epistle|Epistles?)\s+(?:of|to|according)\b/i;

// ---------------------------------------------------------------------------------------------
// 4. Match headwords to our names, recovering damaged ones by alphabetical position.
const out = new Map();
let matched = 0, recovered = 0;
const recoveredList = [];
for (let e = 0; e < starts.length; e++) {
  const s = starts[e];
  const to = e + 1 < starts.length ? starts[e + 1].line : lines.length;
  const first = lines[s.line];
  // Several names may share an article: "A^bram — exalted father; A'^braham — father of a multitude — son of Terah…".
  const heads = [{ head: s.head, key: s.key }];
  const alt = first.slice(first.match(HEAD)[0].length).match(/^[^—]{1,40}?;\s*([A-Z][A-Za-z^'`’]+)\s?—/);
  if (alt) heads.push({ head: alt[1], key: keyOf(alt[1]) });
  let keys = heads.map((h) => h.key).filter((k) => nameKeys.has(k));
  if (!keys.length) {
    const near = nameFor(s.key, e > 0 ? starts[e - 1].key : "", e + 1 < starts.length ? starts[e + 1].key : "~");
    if (near) {
      keys = [near];
      recovered++;
      recoveredList.push(`${s.head} -> ${near}`);
    }
  }
  if (!keys.length) continue;
  matched++;
  const p = paragraphs(s.line, to);
  if (!p.length) continue;
  // The meaning Easton gives for the name: between the first two dashes ("Ab'ner — father of
  // light — the son of Ner…"), or a short first sentence before numbered namesakes ("House of
  // bread. (1.) A city…").
  let body = p[0].replace(HEAD, "");
  let m;
  const dash = body.match(/^([^—]{2,60}?)\s?—\s?/);
  if (dash && !/[()]/.test(dash[1])) {
    m = dash[1].replace(/;\s*[A-Z][A-Za-z^'`’]+$/, "").trim();
    body = body.slice(dash[0].length).replace(/^[A-Z][A-Za-z^'`’]+\s?—\s?[^—]{1,60}?—\s?/, "");
  } else {
    const sentence = body.match(/^([A-Za-z][^.()—]{1,40})\.\s+(?=\(1\.?\s?\))/);
    if (sentence) {
      m = sentence[1].trim();
      body = body.slice(sentence[0].length);
    }
  }
  if (NOT_ABOUT_NAME.test(body)) continue;
  p[0] = body.charAt(0).toUpperCase() + body.slice(1);
  if (m) m = repair(m.charAt(0).toLowerCase() + m.slice(1));
  const text = p.map((para) => repair(para));
  for (const key of new Set(keys)) {
    const list = out.get(key) ?? [];
    list.push({ h: display.get(key) ?? clean(s.head), ...(m ? { m } : {}), p: text });
    out.set(key, list);
  }
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const shards = new Map();
for (const [key, list] of out) {
  const id = key[0];
  if (!shards.has(id)) shards.set(id, {});
  shards.get(id)[key] = list;
}
let bytes = 0;
for (const [id, obj] of shards) {
  const json = JSON.stringify(obj);
  bytes += json.length;
  await writeFile(join(OUT, `${id}.json`), json);
}

const words = [...out.values()].flatMap((l) => l.flatMap((e) => (e.p.join(" ").match(/[A-Za-z]+/g) ?? []).filter((w) => /^[a-z]/.test(w))));
const unknown = words.filter((w) => !vocab.has(w)).length;
console.log(`${candidates.length} headword candidates, ${starts.length} entries kept, ${matched} on scripture names (${recovered} damaged headwords recovered)`);
console.log(`${out.size} names with an article, ${(bytes / 1024 / 1024).toFixed(1)} MB; Bible names covered: ${[...nameKeys].filter((k) => out.has(k)).length} of ${nameKeys.size}`);
console.log(`Unrecognized lowercase words in articles: ${((100 * unknown) / words.length).toFixed(1)}% after ${fixes().toLocaleString()} OCR repairs`);
if (process.env.SHOW_RECOVERED) console.log(recoveredList.join("\n"));
