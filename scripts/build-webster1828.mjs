// Builds Webster's 1828 dictionary for the app from the Internet Archive OCR text
// (data/raw/webster1828/, from `npm run dict:fetch`):
//   public/dictionary/<xx>.json   entries by the first two letters of their key: { key: Entry[] }
//   public/dictionary/forms.json  scripture word -> headword key, where they differ ("sleepeth": "sleep")
// Entry: { h: headword as printed ("ABA'SE"), pos?: "v. t.", p: paragraphs[] }. Shapes must match
// src/lib/dictionary.ts. The OCR is imperfect: this fixes the common errors, not all of them.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OUT_DIR as SCRIPTURE_DIR, RAW_DIR } from "./volumes.mjs";
import { lemmaCandidates, words } from "./lib/words.mjs";

const SRC = join(RAW_DIR, "webster1828");
const OUT = "public/dictionary";

// Where the dictionary proper begins and ends in each volume's OCR text (front matter, the
// Additions and errata are left out).
const VOLUMES = [
  { file: "americandictiona01websrich.txt", start: /^A\s+has\s+in\s+English/, end: /^END\s+OF\s+VOL/, first: "A" },
  { file: "americandictiona02websrich.txt", start: /^J\.\s+This\s+/, end: /^ADDITIONS\.\s*$/, first: "J" },
];

// ---------------------------------------------------------------------------------------------
// 1. Lines -> raw entries

// Parts of speech as the OCR misreads them ("71." for "n.", "li. t." for "v. t.").
const POS_FIX = [
  [/^[A-Za-z0-9«)'\-]{1,2}\.\s*[t«]\.(?=\s|$)/, "v. t."],
  [/^[VvDr]\.\s*i\.(?=\s|$)/, "v. i."],
  [/^(?:71|7l|7i|7!|ri|re|«|u|ti|ii|li|ft|ji|Ji|\)i|ra|tu|m|\?!|\?;|7J)\.(?=\s|$)/, "n."],
  [/^o\.(?=\s|$)/, "a."],
  [/^V\.(?=\s|$)/, "v."],
];
const POS = /^(n\.|a\.|v\.\s*t\.|v\.\s*i\.|v\.|pp\.|ppr\.|adv\.|prep\.|conj\.|interj\.|pret\.|pron\.|n\.\s*pl\.|a\.\s*or\s*n\.)/;

/** A running head ("C O E", "ABA") or a page number: not part of any entry. */
const isPageFurniture = (line) => /^[A-Z](?:\s{1,3}[A-Z]){1,3}\s*$/.test(line) || /^[A-Z]{2,4}\s*$/.test(line) || /^\d{1,4}\s*$/.test(line);

/**
 * If `line` starts an entry, its headword, key and the rest of the line. A headword is a run of
 * capitals (with stress marks and hyphens) followed by "," or ";" or a part of speech.
 */
/** Undo the usual OCR damage inside a capitalized headword: "BRETH'iiEN", "F'.\T1IER", "€ARE", "E'lTHER". */
function fixHeadword(w) {
  return w
    .replace(/’/g, "'")
    .replace(/[\^■|]/g, "")
    .replace(/€/g, "C")
    .replace(/VV|\\V/g, "W")
    .replace(/([CSTGW])(?:II|lI|Il|ll|1I|11|1l)(?=[A-Z'])/g, "$1H") // CH, SH, TH, GH, WH read as "CII", "Sll"…
    .replace(/\.?\\/g, "A")
    .replace(/(?<=[A-Z'])(?:ii|1I|1i|li|Ii)(?=[A-Z'])/g, "H")
    .replace(/[1l!i]/g, "I")
    .replace(/0/g, "O");
}

function headword(line) {
  // OCR sometimes prefixes the first capital with junk ("iVBAN'DONING", "rVY", "!bA'RE").
  const m = line.match(/^[^A-Za-z€\\]{0,2}([a-z|!]{0,2})([A-Z€][A-Za-z0-9'’\-\\.^■|€!]*?(?: [A-Z][A-Z'’\-]+){0,2})(,|;|\.(?=\s)|\s+(?=[a-z]{1,4}\.\s))\s*(.*)$/);
  if (!m) return null;
  let [, junk, word, sep, rest] = m;
  const raw = word;
  word = fixHeadword(word);
  if (/[^A-Za-z' -]/.test(word) || /\.$/.test(raw)) return null;
  const letters = word.replace(/[^A-Za-z]/g, "");
  const lower = (word.match(/[a-z]/g) ?? []).length;
  if (letters.length > 1 && (letters.length - lower < 2 || lower > 1)) return null;
  if (junk === "iV") word = "A" + word.slice(1); // "iVBAN'DONING" -> "ABAN'DONING"
  if (junk === "r" && word.startsWith("V")) word = "I" + word; // "rVY" -> "IVY"
  for (const [re, to] of POS_FIX) rest = rest.replace(re, to);
  // After a comma anything may follow; after a period or a space it must be a part of speech or an etymology.
  if (sep !== "," && sep !== ";" && !POS.test(rest) && !/^\[/.test(rest)) return null;
  const key = word.toLowerCase().replace(/'/g, "").replace(/ /g, "-").replace(/^-+|-+$/g, "");
  if (!/^[a-z][a-z-]*$/.test(key)) return null;
  const pos = rest.match(POS)?.[1].replace(/\s+/g, " ");
  if (pos) rest = rest.slice(rest.match(POS)[0].length).trim();
  return { word, key, pos, rest };
}

/**
 * A headword whose first letter the OCR mangled ("^L'SO, adv." for ALSO, "jJiL'TAR, n." for ALTAR):
 * the rest of the word, to be completed from the neighboring entries.
 */
function headless(line) {
  const m = line.match(/^(\S{1,4}?)([A-Z][A-Z'\-]{2,})(,|\s+(?=[a-z]{1,4}\.\s))\s*(.*)$/);
  if (!m || !/[^A-Z]/.test(m[1])) return null;
  let [, , tail, sep, rest] = m;
  for (const [re, to] of POS_FIX) rest = rest.replace(re, to);
  if (sep !== "," && !POS.test(rest)) return null;
  const pos = rest.match(POS)?.[1].replace(/\s+/g, " ");
  if (pos) rest = rest.slice(rest.match(POS)[0].length).trim();
  return { tail, pos, rest };
}

/** Two-letter sort value of a key ("ab" < "ac"), for the alphabetical-order check. */
const order = (key) => {
  const k = key.replace(/-/g, "");
  return (k.charCodeAt(0) - 97) * 27 + (k.length > 1 ? k.charCodeAt(1) - 96 : 0);
};

/**
 * Indexes of the candidates that form the longest run in alphabetical order (by first two letters).
 * OCR false starts ("BAD," at a line start in the middle of the A's) fall out of that run.
 */
function longestOrderedRun(values) {
  const tails = [], tailIdx = [], prev = new Array(values.length).fill(-1);
  values.forEach((v, i) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] <= v) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = v;
    tailIdx[lo] = i;
    prev[i] = lo > 0 ? tailIdx[lo - 1] : -1;
  });
  const keep = new Set();
  for (let i = tailIdx[tails.length - 1]; i >= 0; i = prev[i]) keep.add(i);
  return keep;
}

async function rawEntries() {
  const entries = [];
  for (const vol of VOLUMES) {
    const lines = (await readFile(join(SRC, vol.file), "utf8")).split(/\r?\n/);
    const from = lines.findIndex((l) => vol.start.test(l));
    const to = lines.findIndex((l, i) => i > from && vol.end.test(l));
    if (from < 0 || to < 0) throw new Error(`${vol.file}: couldn't find the dictionary's start or end`);

    // Where two columns ran together, an entry can start mid-line ("…mentioned. HAIL, 71. [Sax…"):
    // break the line there so the headword is seen.
    const body = lines
      .slice(from, to)
      .map((l) => l.replace(/\s+$/, ""))
      .filter((l) => !isPageFurniture(l.trim()))
      .flatMap((l) => {
        const m = l.match(/^(.*?[.;\]]\s+)([A-Z][A-Z'\-]{2,},\s+(?:n|a|v|adv|71|7i|ppr|pp)\.\s+.*)$/);
        return m ? [m[1], m[2]] : [l];
      });
    const found = body.map(headword);
    const candidates = found.flatMap((h, i) => (h ? [i] : []));
    const keep = longestOrderedRun(candidates.map((i) => order(found[i].key)));
    const starts = new Set(candidates.filter((_, n) => keep.has(n)));

    // Second pass: complete headwords that lost their first letter, if they fit between neighbors.
    const sorted = [...starts].sort((a, b) => a - b);
    const flat = (k) => k.replace(/-/g, "");
    let s = 0;
    body.forEach((line, i) => {
      while (s < sorted.length && sorted[s] < i) s++;
      if (starts.has(i) || s === 0 || s >= sorted.length) return;
      // Either junk replaced the first letter, or a wrong capital did ("HAIL" for SAIL).
      const full = found[i];
      const h = headless(line) ?? (full ? { tail: full.word.slice(1), pos: full.pos, rest: full.rest } : null);
      if (!h) return;
      const prev = found[sorted[s - 1]].key, next = found[sorted[s]].key;
      for (const letter of new Set([prev[0], next[0]])) {
        const word = letter.toUpperCase() + h.tail;
        const key = word.toLowerCase().replace(/'/g, "");
        if (flat(prev) <= flat(key) && flat(key) <= flat(next)) {
          found[i] = { word, key, pos: h.pos, rest: h.rest };
          starts.add(i);
          break;
        }
      }
    });

    let current = { word: vol.first, key: vol.first.toLowerCase(), lines: [] };
    entries.push(current);
    body.forEach((line, i) => {
      if (starts.has(i)) {
        const h = found[i];
        current = { word: h.word, key: h.key, pos: h.pos, lines: h.rest ? [h.rest] : [] };
        entries.push(current);
      } else {
        current.lines.push(line);
      }
    });
  }
  return entries;
}

// ---------------------------------------------------------------------------------------------
// 2. Entry lines -> clean paragraphs

/** Split at blank lines and sense numbers, join hyphenated line breaks, tidy spacing. */
function paragraphs(lines) {
  const paras = [];
  let cur = "";
  const flush = () => {
    if (cur.trim()) paras.push(cur.trim());
    cur = "";
  };
  for (const line of lines) {
    const t = line.trim();
    if (!t) {
      // A blank line ends a paragraph only if the text so far reads as finished.
      if (/[.\]:;!?"]$/.test(cur.trim())) flush();
      continue;
    }
    if (/^\d{1,2}\.\s/.test(t)) flush();
    if (!cur) cur = t;
    else if (/[a-z]-$/.test(cur) && /^[a-z]/.test(t)) cur = cur.slice(0, -1) + t;
    else cur += " " + t;
  }
  flush();
  // An etymology in brackets often spans several OCR fragments; keep it in one paragraph.
  const merged = [];
  for (const p of paras) {
    const last = merged[merged.length - 1];
    if (last && last.startsWith("[") && !last.includes("]")) merged[merged.length - 1] = last + " " + p;
    else merged.push(p);
  }
  // The first definition often runs on after the etymology's closing bracket ("…No. 16.]. Belief;").
  const split = merged.flatMap((p, i) => {
    const close = p.indexOf("]");
    if (i > 1 || !p.startsWith("[") || close < 0 || close >= p.length - 2) return [p];
    const after = p.slice(close + 1).replace(/^[\s.,;:]+/, "");
    return after.length > 1 ? [p.slice(0, close + 1), /^\d/.test(after) ? after : `1. ${after}`] : [p.slice(0, close + 1)];
  });
  return split.map(tidy).filter((p) => p.length > 1);
}

function tidy(s) {
  return s
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,;:.?!\]\)])/g, "$1")
    .replace(/([\[(])\s+/g, "$1")
    .replace(/\[(?:JVot|Xot|Abi|Noi|IVot)\b/g, "[Not")
    .trim();
}

// ---------------------------------------------------------------------------------------------
// 3. OCR word repair
//
// A word not found in the vocabulary is replaced when one of the usual OCR confusions turns it
// into a word that is. Brackets (etymologies, full of foreign words) and capitalized words
// (authors, names) are left alone.

const CONFUSIONS = [
  ["li", "h"], ["il", "h"], ["tl", "th"], ["U", "li"], ["fl", "ff"], ["fl", "ffi"], ["fi", "ffi"], ["rn", "m"], ["m", "rn"], ["im", "u"], ["iu", "in"],
  ["ii", "u"], ["ii", "n"], ["c", "e"], ["e", "c"], ["o", "c"], ["c", "o"], ["1", "l"], ["l", "i"], ["i", "l"], ["f", "t"],
  ["t", "f"], ["h", "b"], ["b", "h"], ["n", "u"], ["u", "n"], ["^", "s"], ["«", "s"], ["0", "o"], ["v", "y"], ["y", "v"],
  ["cl", "d"], ["d", "cl"], ["ri", "n"], ["in", "m"], ["ni", "m"], ["vv", "w"], ["£", "f"],
];

function repairer(vocab) {
  const cache = new Map();
  const fix = (w) => {
    if (cache.has(w)) return cache.get(w);
    let best = null;
    const lower = w.toLowerCase();
    if (!vocab.has(lower)) {
      for (const [from, to] of CONFUSIONS) {
        for (let i = w.indexOf(from); i >= 0 && !best; i = w.indexOf(from, i + 1)) {
          const cand = w.slice(0, i) + to + w.slice(i + from.length);
          if (vocab.has(cand.toLowerCase())) best = cand;
        }
        if (best) break;
      }
    }
    cache.set(w, best);
    return best;
  };
  let fixes = 0;
  const repair = (text) =>
    text.replace(/\[[^\]]*\]|[A-Za-z£^«01]*[a-z£^«][A-Za-z£^«01]*/g, (tok) => {
      if (tok.startsWith("[") || tok.length < 3) return tok;
      // "Ufe" is "life", not a name: a capital U often stands for "li".
      if (/^U[a-z]+$/.test(tok) && vocab.has("li" + tok.slice(1))) return fixes++, "li" + tok.slice(1);
      if (/^[A-Z][a-z]/.test(tok)) return tok;
      const f = fix(tok);
      if (f) fixes++;
      return f ?? tok;
    });
  return { repair, fixes: () => fixes };
}

// ---------------------------------------------------------------------------------------------
// 4. Scripture words, coverage and output

/** Every word in the Standard Works with its count, and the set of proper names (words never written lowercase). */
async function scriptureWords() {
  const counts = new Map();
  const lowercase = new Set();
  for (const vol of await readdir(SCRIPTURE_DIR, { withFileTypes: true })) {
    if (!vol.isDirectory()) continue;
    for (const f of await readdir(join(SCRIPTURE_DIR, vol.name))) {
      const book = JSON.parse(await readFile(join(SCRIPTURE_DIR, vol.name, f), "utf8"));
      for (const ch of book.chapters)
        for (const v of ch.verses) {
          for (const w of words(v)) counts.set(w, (counts.get(w) ?? 0) + 1);
          for (const w of v.match(/\b[a-z][a-z'’-]*/g) ?? []) lowercase.add(w.replace(/’/g, "'"));
        }
    }
  }
  const names = new Set([...counts.keys()].filter((w) => !lowercase.has(w)));
  return { counts, names };
}

const raw = await rawEntries();
const { counts: scripture, names } = await scriptureWords();

// Vocabulary for OCR repair: every headword, every scripture word, and any word the OCR text
// itself uses often enough to be real.
const freq = new Map();
for (const e of raw) for (const l of e.lines) for (const w of l.toLowerCase().match(/[a-z]+/g) ?? []) freq.set(w, (freq.get(w) ?? 0) + 1);
const vocab = new Set([...raw.map((e) => e.key), ...scripture.keys()]);
// A frequent word is real unless it is itself a common misreading ("tlie", "witli" appear thousands of times).
const core = repairer(vocab);
for (const [w, n] of freq) if (n >= 8 && core.repair(w) === w) vocab.add(w);
const { repair, fixes } = repairer(vocab);

// A headword the OCR damaged ("brethhen" from "BRETH'iiEN") is renamed when one OCR confusion
// turns it into a scripture word that would otherwise have no entry.
// Only confusions that real words rarely produce: Webster has many rare words one letter away from
// a scripture word (graff/graft, weever/weaver, hock/hook), and those must keep their names.
// `sure` confusions never come from real spelling; the others only rename into a word that has no entry yet.
const KEY_CONFUSIONS = [
  ["q", "o", "sure"], ["qq", "oo", "sure"], ["hh", "hr", "sure"], ["ii", "u", "sure"], ["vv", "w", "sure"],
  ["h", "r"], ["h", "n"], ["i", "l"], ["l", "i"], ["rn", "m"], ["e", "c"], ["c", "e"], ["v", "y"],
];
const rawKeys = new Set(raw.map((e) => e.key));
let renamed = 0;
for (const e of raw) {
  // A damaged headword is a one-off; a word the text uses elsewhere is real.
  if (scripture.has(e.key) || (freq.get(e.key) ?? 0) > 0) continue;
  for (const [from, to, sure] of KEY_CONFUSIONS) {
    let hit = null;
    for (let i = e.key.indexOf(from); i >= 0 && !hit; i = e.key.indexOf(from, i + 1)) {
      const cand = e.key.slice(0, i) + to + e.key.slice(i + from.length);
      const endsInY = from === "v" && i === e.key.length - 1; // "calmlv" -> "calmly"
      if (scripture.has(cand) && !names.has(cand) && order(cand) === order(e.key) && (sure || endsInY || !rawKeys.has(cand))) hit = cand;
    }
    if (hit) {
      if (process.env.SHOW_RENAMES) console.log(`  rename ${e.key} -> ${hit}`);
      e.key = hit;
      e.word = hit.toUpperCase();
      renamed++;
      break;
    }
  }
}

const byKey = new Map();
for (const e of raw) {
  const p = paragraphs(e.lines).map(repair);
  if (!p.length && !e.pos) continue;
  const entry = { h: e.word, ...(e.pos ? { pos: e.pos } : {}), p };
  const list = byKey.get(e.key) ?? [];
  // Some pages were scanned twice; keep one copy of an entry.
  if (list.some((x) => x.pos === entry.pos && x.p[0]?.slice(0, 40) === p[0]?.slice(0, 40))) continue;
  list.push(entry);
  byKey.set(e.key, list);
}

// Scripture word -> headword. Only words whose headword differs from the word are stored.
const forms = {};
let covered = 0, coveredUses = 0, totalUses = 0, nameHits = 0;
const missing = [];
for (const [w, n] of scripture) {
  if (names.has(w)) {
    // Names aren't counted, but link the few Webster defines (Abaddon, Sabbath…).
    if (byKey.has(w)) nameHits++;
    continue;
  }
  totalUses += n;
  const hit = lemmaCandidates(w).find((c) => byKey.has(c));
  if (hit) {
    covered++;
    coveredUses += n;
    if (hit !== w) forms[w] = hit;
  } else missing.push([w, n]);
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const shards = new Map();
for (const [key, list] of byKey) {
  const s = key.replace(/-/g, "").slice(0, 2).padEnd(2, "_");
  if (!shards.has(s)) shards.set(s, {});
  shards.get(s)[key] = list;
}
let bytes = 0;
for (const [s, obj] of shards) {
  const json = JSON.stringify(obj);
  bytes += json.length;
  await writeFile(join(OUT, `${s}.json`), json);
}
await writeFile(join(OUT, "forms.json"), JSON.stringify(forms));

const pct = (a, b) => ((100 * a) / b).toFixed(1) + "%";
console.log(`${raw.length.toLocaleString()} entries, ${byKey.size.toLocaleString()} headwords, ${shards.size} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
console.log(`OCR words repaired: ${fixes().toLocaleString()}, damaged headwords renamed: ${renamed}`);
const common = scripture.size - names.size;
console.log(`Scripture words with a definition: ${covered.toLocaleString()} of ${common.toLocaleString()} (${pct(covered, common)}), ${pct(coveredUses, totalUses)} of all word uses; ${names.size.toLocaleString()} proper names skipped (${nameHits} defined)`);
missing.sort((a, b) => b[1] - a[1]);
console.log(`Most frequent words without one: ${missing.slice(0, 40).map(([w, n]) => `${w}(${n})`).join(" ")}`);
