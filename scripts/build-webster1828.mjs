// Builds Webster's 1828 dictionary for the app from the OCR of the University of California's scan:
// our own page by page (data/raw/webster1828/pages/, see volumeText) or the Internet Archive's
// (data/raw/webster1828/, from `npm run dict:fetch`):
//   public/dictionary/<xx>.json   entries by the first two letters of their key: { key: Entry[] }
//   public/dictionary/forms.json  scripture word -> headword key, where they differ ("sleepeth": "sleep")
// Entry: { h: headword as printed ("ABA'SE"), pos?: "v. t.", p: paragraphs[] }. Shapes must match
// src/lib/dictionary.ts. The OCR is imperfect: this fixes the common errors, not all of them.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OUT_DIR as SCRIPTURE_DIR, RAW_DIR } from "./volumes.mjs";
import { LOST_HEADWORDS, lemmaCandidates, words } from "./lib/words.mjs";
import { makeRepairer } from "./lib/ocr-repair.mjs";
import { DICT_FIXES, applyDictFixes } from "./lib/dict-fixes.mjs";
import { barredEnding, betterReading, damagedHead, isSure, makeLexicon, makeSpelling, plainHead, resolveHead, strandedRuns } from "./lib/webster-heads.mjs";
import { recoverPos, websterParagraphs } from "./lib/webster-text.mjs";
import { ANSWERS, isFirstHalf, oneLine, placeAnswers, readHead, readJson, writeJson } from "./headwords/lib.mjs";

const SRC = join(RAW_DIR, "webster1828");
const OUT = process.env.DICT_OUT ?? "public/dictionary"; // DICT_OUT builds elsewhere, for comparing

// Where the dictionary proper begins and ends in each volume's OCR text (front matter, the
// Additions and errata are left out).
const VOLUMES = [
  // Our OCR read "A has" as "-1 has": the start allows a letter or two of junk.
  { file: "americandictiona01websrich.txt", pages: "01", start: /^\S{1,2}\s+has\s+in\s+English/, end: /^END\s+OF\s+VOL/, first: "A" },
  { file: "americandictiona02websrich.txt", pages: "02", start: /^J\.\s+This\s+/, end: /^ADDITIONS\.\s*$/, first: "J" },
];

// The text comes page by page from data/raw/webster1828/pages/ (scripts/ocr/webster_ocr.py, owner-run,
// not committed) when it is there: for each page the AI-checked merge (merged/), else the better of our
// Tesseract reading (ours/) and the Archive's (archive/), by the unrecognized words results.csv records
// and by how many entries each keeps in order (betterReading). Without it, the
// Archive's whole-volume text file. WEBSTER_SOURCE=archive-pages takes only the Archive's pages, and
// WEBSTER_SOURCE=archive the file (both for comparing).
const PAGES = join(SRC, "pages");
const SOURCE = process.env.WEBSTER_SOURCE ?? "best";
const pageUse = new Map(); // which text each page came from, for the report

// Headwords the owner read off the scans (npm run headwords). LIST_UNRESOLVED=<file> writes down the ones still
// unread, answered or not, and stops there.
const LIST_UNRESOLVED = process.env.LIST_UNRESOLVED;
const headAnswers = LIST_UNRESOLVED || SOURCE !== "best" ? {} : readJson(process.env.HEADWORD_ANSWERS ?? ANSWERS, {});
const unresolved = [], staleAnswers = [];
let answered = 0;

/** The volume's text as { line, page }: `page` is "01-n0101", or null in the Archive's whole-volume file. */
async function volumeLines(vol, source = SOURCE, count = true) {
  const dir = join(PAGES, vol.pages);
  const names = source === "archive" ? [] : await readdir(join(dir, "archive")).catch(() => []);
  if (!names.length) {
    if (count) pageUse.set("archive file", (pageUse.get("archive file") ?? 0) + 1);
    return (await readFile(join(SRC, vol.file), "utf8")).split(/\r?\n/).map((line) => ({ line, page: null }));
  }
  const better = new Map();
  if (source === "best") {
    const csv = await readFile(join(dir, "results.csv"), "utf8").catch(() => "");
    for (const line of csv.split(/\r?\n/).slice(1)) {
      const [page, archive, ours] = line.split(",");
      if (page) better.set(Number(page), { archive: Number(archive), ours: Number(ours) });
    }
  }
  const merged = new Set(source === "best" ? await readdir(join(dir, "merged")).catch(() => []) : []);
  const pages = [];
  for (const name of names.filter((n) => /^n\d+\.txt$/.test(n)).sort()) {
    const n = Number(name.slice(1, -4));
    let use = merged.has(name) ? "merged" : "archive";
    // Ours mixes the columns where R ends and S begins (SABBATH's senses under RYE).
    const spliced = dir.replace(/\\/g, "/").endsWith("/02") && n === 507;
    if (use === "archive" && better.has(n) && !spliced) {
      const read = async (source) => ({ source, bad: better.get(n)[source], text: await readFile(join(dir, source, name), "utf8") });
      use = betterReading(await read("archive"), await read("ours")).source;
    }
    if (count) pageUse.set(use, (pageUse.get(use) ?? 0) + 1);
    const page = `${vol.pages}-${name.slice(0, -4)}`;
    if (pages.length) pages.push({ line: "", page });
    for (const line of (await readFile(join(dir, use, name), "utf8")).split(/\r?\n/)) pages.push({ line, page });
  }
  return pages;
}

// ---------------------------------------------------------------------------------------------
// 1. Lines -> raw entries

// Parts of speech as the OCR misreads them ("71." for "n.", "li. t." for "v. t.").
const POS_FIX = [
  [/^v\.\s*[7z]\.(?=\s|$)/, "v. i."], // Tesseract: "v. 7." / "v. ¢."
  [/^v\.\s*¢\.(?=\s|$)/, "v. t."],
  [/^[A-Za-z0-9«)'\-]{1,2}\.\s*[t«]\.(?=\s|$)/, "v. t."],
  [/^[VvDr]\.\s*i\.(?=\s|$)/, "v. i."],
  [/^(?:7!|J!)\s*\.(?=\s*\[)/, "n."], // "7! . [Sax…" / "J!. [Sax…" before an etymology
  [/^(?:71|7l|7i|7!|ri|re|«|u|ti|ii|li|ft|ji|Ji|\)i|ra|tu|m|\?!|\?;|7J)\.(?=\s|$)/, "n."],
  // Tesseract's readings of the italic "n." ("x.", "xn.", "2."), checked against the Archive's
  // reading of the same headwords
  [/^(?:x|xn|nx|vn|zn|nv|2x|nn|2)\.(?=\s|$)/, "n."],
  [/^n,(?=\s)/, "n."],
  [/^»v\.(?=\s|$)/, "v."],
  [/^«a\.(?=\s|$)/, "a."],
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
    .replace(/[’/]/g, "'") // Tesseract's stress mark can be "/" ("A€/CURATE")
    .replace(/[\^■|]/g, "")
    .replace(/€/g, "C")
    .replace(/VV|\\V/g, "W")
    .replace(/([CSTGW])(?:II|lI|Il|ll|1I|11|1l)(?=[A-Z']|$)/g, "$1H") // CH, SH, TH, GH, WH read as "CII", "Sll"…
    .replace(/\.?\\/g, "A")
    // A lowercase "e" among capitals is a "C" ("ACeOM'PLISH", "DEeLI'NE"), and "tI" before E or
    // I a "G" ("IM'AtIE", "LAN'GUAtIE", "DIL'ItIENT"); before "ON" or "C" it is "TI"
    // (ANNIHILA'tION, HERE'tIC).
    .replace(/(?<=[A-Z'])e(?=[A-Z']|$)|^e(?=[A-Z]{2})/g, "C")
    .replace(/(?<=[A-Z'])t[Il1i](?=[EI])/g, "G")
    .replace(/(?<=[A-Z'])(?:ii|1I|1i|li|Ii)(?=[A-Z'])/g, "H")
    .replace(/[1l!i]/g, "I")
    .replace(/0/g, "O");
}

function headword(line) {
  // OCR sometimes prefixes the first capital with junk ("iVBAN'DONING", "rVY", "!bA'RE").
  const m = line.match(/^[^A-Za-z€\\]{0,2}([a-z|!]{0,2})([A-Z€][A-Za-z0-9'’/\-\\.^■|€!]*?(?: [A-Z][A-Z'’\-]+){0,2})(,|;|\.(?=\s)|\s+(?=[a-z]{1,4}\.\s))\s*(.*)$/);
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

/** A damaged headword's line taken apart: what was read of it, its part of speech and the rest. */
function readDamaged(line) {
  const head = damagedHead(line);
  if (!head) return null;
  let rest = head.rest;
  for (const [re, to] of POS_FIX) rest = rest.replace(re, to);
  rest = rest.replace(/^(?:nm|mn|ji|Ji|»|m)\.?(?=\s)/, "n.");
  const pos = rest.match(POS)?.[1].replace(/\s+/g, " ");
  if (pos) rest = rest.slice(rest.match(POS)[0].length).trim();
  return { ...head, pos, rest };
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

const rescued = { rescued: 0, reordered: 0 }; // headwords recovered by their place in the alphabet, for the report

async function rawEntries(source = SOURCE, count = true, lexicon = null) {
  const entries = [];
  for (const vol of VOLUMES) {
    const lines = await volumeLines(vol, source, count);
    const from = lines.findIndex((l) => vol.start.test(l.line));
    const to = lines.findIndex((l, i) => i > from && vol.end.test(l.line));
    if (from < 0 || to < 0) throw new Error(`${vol.file}: couldn't find the dictionary's start or end`);

    // Where two columns ran together, an entry can start mid-line ("…mentioned. HAIL, 71. [Sax…"):
    // break the line there so the headword is seen.
    const breakLine = (l) => {
      const m = l.match(/^(.*?[.;\]]\s+)([A-Z][A-Z'\-]{2,},\s+(?:n|a|v|adv|71|7i|ppr|pp)\.\s+.*)$/);
      if (m) return [m[1], m[2]];
      // The same with a damaged headword ("…of the tail. €CLIMAT'I€, a. Pertaining…").
      if (lexicon) {
        for (const at of l.matchAll(/[.;\]]\s+(?=[A-Z€'"][A-Z€'’])/g)) {
          const i = at.index + at[0].length;
          if (damagedHead(l.slice(i))) return [l.slice(0, i), l.slice(i)];
        }
      }
      return [l];
    };
    const pageOf = []; // the scan page each line of the body is on
    const body = lines
      .slice(from, to)
      .map((l) => ({ ...l, line: l.line.replace(/\s+$/, "") }))
      .filter((l) => !isPageFurniture(l.line.trim()))
      .flatMap(({ line, page }) => {
        const parts = breakLine(line);
        for (const _ of parts) pageOf.push(page);
        return parts;
      })
      // A headword whose first capital the scan set apart ("F  ARTHING, n.", "B  ALM, v.t."): join
      // it back on; a lone "I" there is the column rule read as a letter ("I  HEADER, n."), so it
      // goes. A wrong join falls out of the alphabetical-order check like any other false start.
      .map((l) =>
        l.replace(/^([A-Z])\s{1,3}(?=[A-Z]{2}[A-Z'\-]*,\s+(?:n|a|v|adv|ppr|pp)\.)/, (_, c) => (c === "I" ? "" : c)),
      )
      // Tesseract sets a space after a headword's stress mark ("ABASH' ING, ppr."): join it.
      .map((l) => l.replace(/^(\S{0,3}[A-Z][A-Z'’\-€]*['’])\s+(?=[A-Z]{2,}[A-Z'’\-€]*[,;\s])/, "$1"));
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

    if (lexicon) {
      const at = [...starts].sort((a, b) => a - b);
      const flatAt = (j) => flat(found[at[j]].key);
      const show = (what, seen, key, j, rest) => {
        if (count) rescued[what]++;
        if (count && process.env.SHOW_RESCUES) console.log(`  ${what} ${seen} -> ${key} (${found[at[Math.max(0, j - 1)]].key} … ${found[at[Math.min(at.length - 1, j)]].key}) ${rest.slice(0, 50)}`);
      };
      // Third pass: a headword out of order between neighbors that are in order was misread as another
      // word ("TROTH" for TRUTH between TRUSTY and TRUTHFUL). Webster's order slips now and then, so a
      // real word moves only to one that would otherwise have no entry.
      const heads = new Set(at.map((i) => found[i].key));
      for (let j = 2; j < at.length - 2; j++) {
        const h = found[at[j]], key = flat(h.key);
        const [p2, p1, n1, n2] = [flatAt(j - 2), flatAt(j - 1), flatAt(j + 1), flatAt(j + 2)];
        if (!(p1 <= n1 && (p2 <= p1 || n1 <= n2)) || (p1 <= key && key <= n1)) continue;
        const to = resolveHead(h.word, found[at[j - 1]].key, found[at[j + 1]].key, lexicon, h.pos, 1.4);
        if (!to || flat(to) === key) continue;
        // CONICALLY, PITTED and UNCLIPPED are real words too, by the words they are made from.
        const real = isSure(h.key, lexicon) || h.key.split("-").every((w) => lexicon.uses.has(w)) || lemmaCandidates(h.key, { strict: true }).some((c) => c !== h.key && isSure(c, lexicon)) || (/^un/.test(h.key) && lexicon.uses.has(h.key.slice(2)));
        if (real && (heads.has(to) || !isSure(to, lexicon))) continue;
        show("reordered", h.word, to, j, h.rest);
        found[at[j]] = { ...h, word: to.toUpperCase(), key: to };
        heads.add(to);
      }
      // Fourth pass: damaged headwords, by the words that belong between their neighbors.
      let k = 0;
      const stranded = [];
      let before = null; // the last one recovered since the start before it
      body.forEach((line, i) => {
        while (k < at.length && at[k] <= i) {
          k++;
          before = null;
        }
        if (starts.has(i) || k < 1 || k >= at.length) return;
        const head = readDamaged(line);
        if (!head) return;
        const { pos, rest } = head;
        const near = (j) => found[at[Math.max(0, Math.min(at.length - 1, j))]].key;
        const span = (n) => Array.from({ length: 2 * n }, (_, j) => near(k - n + j)).sort((a, b) => (flat(a) < flat(b) ? -1 : 1));
        // A neighbor can itself be damaged: then look a little wider.
        const wide = span(4);
        let key = resolveHead(head.token, before ?? near(k - 1), near(k), lexicon, pos)
          ?? resolveHead(head.token, near(k - 2), near(k + 1), lexicon, pos)
          ?? resolveHead(head.token, wide[0], wide[7], lexicon, pos);
        if (!key) {
          // Columns out of order put a clean headword among the wrong neighbors ("AZ'YME" after BABOON).
          const plain = plainHead(head.token), page = span(40);
          if (pos && plain.length > 3 && isSure(plain, lexicon) && !heads.has(plain) && flat(page[0]) <= plain && plain <= flat(page[79])) key = plain;
        }
        if (!key) {
          stranded.push({ line: i, token: head.token, pos, rest, before: near(k - 1), after: near(k) });
          return;
        }
        const as = fixHeadword(head.token);
        const word = (plainHead(as) === flat(key) && /^[A-Z' -]+$/.test(as) ? as : key.toUpperCase()) + (head.also ? ` or ${fixHeadword(head.also)}` : "");
        found[i] = { word, key, pos, rest };
        starts.add(i);
        heads.add(key);
        before = key;
        show("rescued", head.token, key, k, rest);
      });
      const runs = strandedRuns(stranded);
      for (const { line, token, key, pos, rest } of runs) {
        if (heads.has(key)) continue;
        found[line] = { word: fixHeadword(token), key, pos, rest };
        starts.add(line);
        heads.add(key);
        show("rescued", token, key, 0, rest);
      }
      const unread = count ? stranded.filter((s) => !starts.has(s.line)) : [];
      if (process.env.SHOW_RESCUES) for (const s of unread) console.log(`  unresolved ${s.token} (${s.before} … ${s.after}) ${s.pos ?? "?"} ${s.rest.slice(0, 40)}`);
      for (const { line: i, token, pos, rest, before, after } of unread)
        unresolved.push({ page: pageOf[i], line: oneLine(body[i]), token: oneLine(token), pos: pos ?? "", rest: oneLine(rest), before, after, text: body.slice(Math.max(0, i - 6), i + 9), at: Math.min(6, i) });
      // Last, the headwords a person read off the page: they change nothing but where their own line begins.
      if (count && pageOf[0]) {
        const mine = Object.fromEntries(Object.entries(headAnswers).filter(([, a]) => a.page.startsWith(vol.pages)));
        const { placed, stale } = placeAnswers(mine, body.map((line, i) => ({ line, page: pageOf[i] })));
        staleAnswers.push(...stale);
        for (const [i, a] of placed) {
          const { h, key } = readHead(a.h);
          const { pos, rest } = readDamaged(body[i]) ?? headword(body[i]) ?? {};
          if (rest === undefined) {
            staleAnswers.push(`${a.page} ${a.h}`);
            continue;
          }
          found[i] = { word: h, key, pos, rest, confirmed: true };
          starts.add(i);
          answered++;
          // The first half of its name, left on the line above, isn't part of the entry before it.
          const above = [i - 1, i - 2].find((j) => body[j]?.trim());
          if (above !== undefined && !starts.has(above) && isFirstHalf(body[above], h)) body[above] = "";
        }
      }
    }

    let current = { word: vol.first, key: vol.first.toLowerCase(), lines: [] };
    entries.push(current);
    body.forEach((line, i) => {
      if (starts.has(i)) {
        const h = found[i];
        current = { word: h.word, key: h.key, pos: h.pos, lines: h.rest ? [h.rest] : [], ...(h.confirmed ? { confirmed: true } : {}) };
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

/**
 * Bracket depth of a text, counting only plausible brackets. OCR puts "[" inside words
 * ("o[box", "S[)reading", "0[ousel") and "]" mid-etymology (after a comma, a hyphenated
 * fragment, or a language abbreviation like "L." / "It."): those are not bracket opens or
 * closes, and counting them traps definitions inside fake brackets. A real "[" follows a
 * space, start, "(" or quote and begins with a capital or a bracket starter word ("in",
 * "under", "see"…); a real "]" does not follow "-", "," or ":" or a language abbreviation.
 */
const BRACKET_STARTERS = new Set(["in", "under", "from", "see", "not", "little", "a", "an", "the", "obs", "rarely", "sometimes", "chiefly", "properly", "figuratively", "literally", "originally", "probably", "perhaps", "strictly", "loosely", "hence", "whence", "contracted", "corruption", "diminutive", "augmentative", "frequentative", "causative", "desiderative", "inchoative", "intensive", "privative", "negative", "prefix", "suffix", "root", "same", "allied", "compare", "qv", "qu"]);
const LANG_ABBREV = new Set(["l", "it", "sp", "fr", "gr", "d", "g", "sw", "dan", "russ", "port", "arm", "heb", "w", "ir", "qu", "sax", "ar"]);
const isBracketOpen = (s, i) => {
  const prev = i === 0 ? "" : s[i - 1];
  if (prev && !/[\s(>"'“‘]/.test(prev)) return false;
  const next = s.slice(i + 1).match(/^[A-Za-z]+/);
  if (!next) return false;
  if (/^[A-Z]/.test(next[0])) return true;
  return BRACKET_STARTERS.has(next[0].toLowerCase());
};
const isBracketClose = (s, i) => {
  const prev = i === 0 ? "" : s[i - 1];
  if (/[-,:]/.test(prev)) return false;
  // A lone capital before "]" is a truncated language abbreviation ("…; S]" for "Sp."),
  // not the end of the etymology.
  if (/\s[A-Z]$/.test(s.slice(0, i))) return false;
  const word = s.slice(0, i).match(/([A-Za-z]+)\.?\s*$/)?.[1]?.toLowerCase();
  if (word && LANG_ABBREV.has(word) && /\.\s*$/.test(s.slice(0, i))) return false;
  return true;
};
const bracketDepth = (s) => {
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "[" && isBracketOpen(s, i)) d++;
    else if (s[i] === "]" && isBracketClose(s, i)) d = Math.max(0, d - 1);
  }
  return d;
};

/**
 * Where an unclosed etymology bracket most likely ended and the definition began: a sense
 * number, a "}" (a misread "]"), or a definitional opening after a period ("To reside…",
 * "The hundredth part of…", "Ruined; destroyed…"). Etymology prose ("This has been
 * supposed…", "The sense is probably…") does not match: its clauses run long, carry commas,
 * or contain a verb. Returns -1 when no boundary is clear.
 */
function bracketCloseBoundary(rawText) {
  // The OCR lines carry double spaces ("See  Anger.  .  Concern"); collapse them so the
  // punctuation lookbehinds see the ". " they expect. Indexes refer to the collapsed text.
  const text = rawText.replace(/\s+/g, " ");
  const open = text.indexOf("[");
  if (open < 0) return -1;
  const rest = text.slice(open + 1);
  const candidates = [];
  let m;
  const senseRe = /\s(\d{1,2})\.\s+(?=[A-Z])/g;
  while ((m = senseRe.exec(rest))) candidates.push(open + 1 + m.index + 1);
  // A real closing bracket followed by a definitional opening ("[It.] A short song;…",
  // "[ale and con, to know see.] An officer…") ends the bracket there, even when the
  // close follows a language abbreviation. A mid-etymology "]" is followed by more
  // etymology ("Qu. coarse…", "See Anger…"), which has no ";" clause or article opening.
  for (let j = open + 1; j < text.length; j++) {
    if (text[j] !== "]") continue;
    const after = text.slice(j + 1).replace(/^[\s.,;:]+/, "");
    if (/^\d/.test(after) || /^(?:The|A|An|To)\s/.test(after) || (/^[A-Z]/.test(after) && after.slice(0, 40).includes(";"))) candidates.push(j + 1);
  }
  const braceRe = /\}\s+(?=[A-Za-z])/g;
  while ((m = braceRe.exec(rest))) candidates.push(open + 1 + m.index + 1);
  // A usage bracket misclosed with ")" before its authority ("[A low word.) Arbuthnot").
  const parenRe = /\)\s+(?=[A-Z][a-z]+\.?(\s|$))/g;
  while ((m = parenRe.exec(rest))) candidates.push(open + 1 + m.index + 1);
  // "To shake;" is a definition wherever it starts; etymology prose keeps "to" lowercase.
  // (The OCR often puts a space before the semicolon: "Lamentation ; complaint;…".)
  const toRe = /\s(To\s+[a-z'’^)]+\s*;)/g;
  while ((m = toRe.exec(rest))) candidates.push(open + 1 + m.index + 1);
  // A garbled "]" read as "j" or "|" before a definitional opening ("avo^ca.j A violation…").
  const jRe = /[j|]\s+(?=(?:The|A|An|To)\s|[A-Z][a-z'’-]+\s*;)/g;
  while ((m = jRe.exec(rest))) candidates.push(open + 1 + m.index + 1);
  const defRe = /(?<=[.~|)]\s)(?:To\s+[a-z]+|(?:The|A|An)\s+(?:[a-z'’-]+\s+){1,3}?(?:of|for|in|on|to|by)\b|[A-Z][a-z'’-]+(?:\s+[a-z'’-]+){0,4}?\s*;)/g;
  while ((m = defRe.exec(rest))) {
    if (/\b(?:is|was|are|were|has|have|had)\b/.test(m[0])) continue;
    candidates.push(open + 1 + m.index);
  }
  // A capitalized sentence with no etymology markers ("Concern or solicitude respecting
  // some event…", "In surgery, producing…") is the definition starting. Etymology prose
  // carries language abbreviations, "from", "word", "sense", "supposed" or a finite verb.
  const sentRe = /(?<=[.~|)]\s)(?:In\s+[a-z'’^]+(?:\s+[a-z'’^]+)?\s*[,;]|[A-Z][a-z'’-]+(?:\s+[a-z'’-]+,?){4,}?\.)/g;
  while ((m = sentRe.exec(rest))) {
    if (/\b(?:Sax|L|Fr|Gr|D|G|Sw|Dan|Russ|It|Sp|Port|Arm|Heb|W|Ir|Qu|See|from|allied|probably|supposed|word|sense|name|called|rendered|named|is|was|are|were|has|have|had|been|being)\b/.test(m[0])) continue;
    candidates.push(open + 1 + m.index);
  }
  const ok = candidates.filter((c) => c > open + 2).sort((x, y) => x - y);
  return ok.length ? ok[0] : -1;
}

/**
 * Close an unclosed bracket paragraph: split at the definitional boundary when one is clear
 * (the bracket gets its "]" there, the definition starts fresh), otherwise append the "]"
 * at the end. A sense-numbered paragraph keeps its definition in the same paragraph.
 */
function closeBracketText(rawText, numberedSeen) {
  const text = rawText.replace(/\s+/g, " ");
  const b = bracketCloseBoundary(text);
  if (b < 0) return [text.trimEnd().endsWith("]") ? text : text + "]".repeat(bracketDepth(text))];
  let head = text.slice(0, b).trim();
  head = head.endsWith("]") ? head : /[})j|]$/.test(head) ? head.slice(0, -1).trim() + "]" : head + "]";
  // A sense marker the OCR left inside the bracket ("…firmus.) I.]") belongs to the
  // definition after it, not to the etymology: drop it from the bracket text.
  head = head.replace(/\s(?:I|l|1)\.\]$/, "]");
  if (!head.endsWith("]")) head += "]".repeat(bracketDepth(head));
  let tail = text.slice(b).trim();
  if (/^\d{1,2}\.\s/.test(text)) return [`${head} ${tail}`];
  // A lone authority after the bracket ("[A low word.] Arbuthnot") stays with its note.
  if (!/\s/.test(tail)) return [`${head} ${tail}`];
  // The tail is not numbered here: numbering sense 1 is decided once for the whole
  // entry (numberFirstSense), so two bracket splits cannot both invent a "1.".
  return [head, tail];
}

/**
 * Split at blank lines and sense numbers, join hyphenated line breaks, tidy spacing.
 * Bracket depth is tracked across lines: while an etymology bracket is open, neither a blank
 * line nor a sense number ends the paragraph (etymologies contain sentence periods and numbers
 * like "No. 16."). If the bracket never closes in the rest of the entry, it is treated as
 * implicitly closed so a following sense still starts fresh.
 */
/**
 * Tesseract often reads the "]" closing an etymology or a "[Not used.]" as "|", "}" or ")". Left
 * alone, the bracket never closes and the definition after it is folded away with the etymology:
 * while a "[" is open, the first such mark (not inside a word, and a ")" only with no "(" open
 * since the "[") is read as its "]".
 */
function fixMisreadCloses(lines) {
  let depth = 0, parens = 0;
  return lines.map((line) => {
    let out = "";
    for (let i = 0; i < line.length; i++) {
      let ch = line[i];
      if (ch === "[") (depth++, (parens = 0));
      else if (ch === "]") depth = Math.max(0, depth - 1);
      else if (ch === "(") parens++;
      else if (depth > 0 && (ch === "|" || ch === "}" || (ch === ")" && parens === 0)) && !/[A-Za-z]/.test(line[i + 1] ?? "")) {
        ch = "]";
        depth--;
      } else if (ch === ")") parens = Math.max(0, parens - 1);
      out += ch;
    }
    return out;
  });
}

/**
 * An etymology whose "[" the OCR lost ("ASQUINT', adv. De schuinte, a slope; … See Squint.]",
 * for "[D. schuinte"): the entry's opening text closes a "]" it never opened and cites languages.
 */
function restoreEtymologyOpen(lines) {
  const first = lines.findIndex((l) => l.trim());
  if (first < 0 || /^\s*[\[\d]/.test(lines[first])) return lines;
  const text = lines.slice(first).join(" ");
  const close = text.indexOf("]"), open = text.indexOf("[");
  if (close < 0 || close > 300 || (open >= 0 && open < close)) return lines;
  if (!/\b(?:Sax|L|Lat|Fr|Gr|D|G|Sw|Dan|Sp|It|W|Ir|Heb|Ar|Port|Arm|See)\./.test(text.slice(0, close))) return lines;
  const out = [...lines];
  out[first] = "[" + out[first].trimStart();
  return out;
}

function paragraphs(lines) {
  lines = fixMisreadCloses(restoreEtymologyOpen(lines));
  // A run-together next entry can start mid-line ("…(A.: UNDERSET'TER, n. …", garbled
  // "(ilN, n." for GIN): break the line there when the token reads as a headword (mostly
  // capitals, a part of speech after its comma) so it starts its own paragraph.
  const headwordToken = (tok) => {
    const letters = tok.replace(/[^A-Za-z]/g, "");
    const lower = (tok.match(/[a-z]/g) ?? []).length;
    const caps = (tok.match(/[A-Z]/g) ?? []).length;
    return letters.length >= 3 && lower <= 2 && caps >= 1;
  };
  lines = lines.flatMap((line) => {
    const re = /(?<=[.;:\]\\]\s)(\S{0,3}[A-Z][A-Za-z'’\-:;)]{1,}),\s*(?:n|a|v|adv|pp|ppr|[a-z])\./g;
    const cuts = [];
    let m;
    while ((m = re.exec(line))) if (headwordToken(m[1])) cuts.push(m.index);
    if (!cuts.length) return [line];
    const parts = [];
    let prev = 0;
    for (const c of cuts) {
      parts.push(line.slice(prev, c).trim());
      prev = c;
    }
    parts.push(line.slice(prev).trim());
    return parts.filter(Boolean);
  });
  const paras = [];
  let cur = "";
  let depth = 0;
  let seenNumbered = false; // a numbered sense has started in this entry
  const flush = (implicitClose = false) => {
    if (cur.trim()) {
      if (implicitClose && depth > 0) paras.push(...closeBracketText(cur.trim(), seenNumbered));
      else paras.push(cur.trim());
    }
    cur = "";
  };
  // closeBeforeNextSense[i]: a "]" appears in lines[i..next sense line). An open bracket
  // only holds a paragraph together while its close is still ahead within the same sense;
  // a "]" belonging to a later sense does not keep it open (implicit close).
  const isSenseLine = (t) => /^\d{1,2}\.\s/.test(t.replace(/^[\[■\s]+/, "")) || /^[Il]\.\s+[A-Z]/.test(t.replace(/^[\[■\s]+/, ""));
  const headwordLike = (t) => {
    if (
      /^[A-Z][A-Z'’-]{2,}[,;]/.test(t) ||
      /^[A-Z][A-Z'’-]{2,}\s+(?:n|a|v|adv|pp|ppr)\./.test(t) ||
      /^[A-Z][A-Z'’-]{3,}\s+(?=[a-z]{1,3}[.\-\]]|\[)/.test(t)
    )
      return true;
    const m = t.match(/^(\S{0,3}[A-Z][A-Za-z'’\-:;)]{1,}),\s*(?:n|a|v|adv|pp|ppr|[a-z])\./);
    return !!m && headwordToken(m[1]);
  };
  const closeBeforeNextSense = lines.map((_, i) => {
    for (let j = i; j < lines.length; j++) {
      if (j > i && isSenseLine(lines[j].trim())) return false;
      if (lines[j].includes("]")) return true;
    }
    return false;
  });

  lines.forEach((line, idx) => {
    const t = line.trim();
    if (!t) {
      // A blank line ends a paragraph only if the text so far reads as finished. With a
      // bracket open it still ends the paragraph when the definition has clearly begun
      // inside it (a definitional boundary) or the bracket text has run long: holding on
      // for a later "]" traps the definition inside the bracket.
      // An etymology that broke after a language abbreviation ("…Sw. mynta; Dan." /
      // "mynte; G. münze…") is not finished: the abbreviation's period is not a sentence end.
      const midEtymology = depth > 0 && /\b(?:Sax|L|It|Sp|Fr|Gr|D|G|Sw|Dan|Russ|Port|Arm|Heb|W|Ir|Qu|Ar|Eth|Ch|Syr|Goth|Sans|Pers|Teut|Ice|Norm)\.$/.test(cur.trim());
      if (!midEtymology && /[.\]:;!?"]$/.test(cur.trim()) && (depth === 0 || !closeBeforeNextSense[idx] || bracketCloseBoundary(cur) >= 0 || cur.trim().length > 400)) {
        flush(depth > 0);
        depth = 0;
      }
      return;
    }
    // A lone "I" / "l" line is sense 1's number on its own line.
    if (/^[Il]\.?$/.test(t) && depth === 0 && !seenNumbered) {
      flush(false);
      cur = "1.";
      seenNumbered = true;
      return;
    }
    // A spurious "[" (or bracket junk) before a sense number is not a bracket open.
    let text = t.replace(/^[\[■\s]+(?=(?:\d{1,2}|[Il])\.\s)/, "");
    // A garbled numeral token at a line start (".3.", "•38.", "1.3.", ":I2.") is that
    // sense's number: normalize it so the sense starts its paragraph cleanly.
    const numTok = text.match(/^(\S{1,6})\s+(?=[A-Z])/);
    if (numTok && /[0-9]/.test(numTok[1]) && /[^0-9]/.test(numTok[1]) && !/^\d{1,2}\.$/.test(numTok[1])) {
      const digits = numTok[1].replace(/[^0-9I]/g, "").replace(/I/g, "1");
      const n = digits ? Number(digits) : 0;
      if (n >= 1 && n <= 99) text = `${n}. ` + text.slice(numTok[0].length);
    }
    let sense = /^\d{1,2}\.\s/.test(text);
    // "I." / "l." for "1." only where the sequence expects sense 1 (none numbered yet),
    // and only before a definitional clause — a lone authority ("I. Sh.ik.") is not a sense.
    if (!sense && depth === 0 && !seenNumbered && /^[Il]\.\s+[A-Z]/.test(text) && text.slice(text.indexOf(".") + 1).trim().length >= 12) {
      sense = true;
      text = "1. " + text.slice(text.indexOf(".") + 1).trim();
    }
    // A sense line ends the paragraph even with a bracket open, unless the bracket text
    // is still short etymology with no definitional boundary in it yet: a "]" belonging
    // to a later usage note must not hold the sense inside the etymology bracket.
    const holdSense = sense && depth > 0 && closeBeforeNextSense[idx] && bracketCloseBoundary(cur) < 0 && cur.trim().length <= 320;
    if ((sense && !holdSense) || headwordLike(text)) {
      flush(depth > 0);
      depth = 0;
    }
    if (/^\d{1,2}\.\s/.test(text) && depth === 0) seenNumbered = true;
    if (!cur) cur = text;
    else if (/[a-z]-$/.test(cur) && /^[a-z]/.test(text)) cur = cur.slice(0, -1) + text;
    else cur += " " + text;
    depth = bracketDepth(cur);
  });
  flush(depth > 0);
  // An etymology in brackets often spans several OCR fragments; keep it in one paragraph
  // while its bracket is still open — but a sense-numbered or headword-like paragraph
  // (a run-together next entry) starts fresh: the bracket is implicitly closed there.
  const merged = [];
  let mergedNumbered = false;
  for (const p of paras) {
    const last = merged[merged.length - 1];
    if (last && bracketDepth(last) > 0 && !/\]$/.test(last.trim()) && !/^\d{1,2}\.\s/.test(p) && !headwordLike(p)) merged[merged.length - 1] = last + " " + p;
    else {
      if (last && bracketDepth(last) > 0) merged.splice(merged.length - 1, 1, ...closeBracketText(last, mergedNumbered));
      merged.push(p);
    }
    if (/^\d{1,2}\.\s/.test(p)) mergedNumbered = true;
  }
  // The first definition often runs on after the etymology's closing bracket ("…No. 16.]. Belief;").
  // Split at the first closing bracket whose following text starts a definition (a number or a
  // capital): a stray "]" mid-etymology is followed by a lowercase continuation (LORD) and is
  // skipped, while a later "[Not used.]" must not become the split point. With only one "]" in
  // the paragraph it is the close whatever follows (a definition may start lowercase when the
  // OCR damaged its capital, as in BEDSTRAW "btraw").
  const split = merged.flatMap((p) => {
    // The bracket may follow a pronunciation ("angzi'ety. [L. anxietas…] Concern…"):
    // split there too, keeping the prefix with the bracket paragraph.
    if (!p.startsWith("[")) {
      if (/^\d{1,2}\.\s/.test(p)) return [p];
      const openAt = p.indexOf("[");
      if (openAt < 0 || openAt > 60 || !isBracketOpen(p, openAt)) return [p];
    }
    let d = 0;
    const closes = [];
    for (let j = 0; j < p.length; j++) {
      if (p[j] === "[" && isBracketOpen(p, j)) d++;
      else if (p[j] === "]" && isBracketClose(p, j)) {
        d = Math.max(0, d - 1);
        if (d === 0) closes.push(j);
      }
    }
    let chosen = -1;
    for (const c of closes) {
      const after = p.slice(c + 1).replace(/^[\s.,;:!|}]+/, "");
      // The text after the close must read as a definition (a number, a ";" clause, or
      // an article/infinitive opening), not as more etymology ("Eth. … This word, in
      // the Shemitic languages…"), or the split invents a sense out of etymology prose.
      // A short definition followed by a usage note ("Hell. [Not in use.]") counts too.
      if (after.length > 1 && (/^\d/.test(after) || /^(?:The|A|An|To)\s/.test(after) || (/^[A-Z]/.test(after) && after.slice(0, 80).includes(";")) || /^[A-Z][A-Za-z]{1,20}\.\s*\[/.test(after))) {
        chosen = c;
        break;
      }
    }
    if (chosen < 0 && closes.length === 1) {
      const after = p.slice(closes[0] + 1).replace(/^[\s.,;:]+/, "");
      // A lowercase continuation is a definition only when it reads as one (a ";" clause
      // soon after, as in BEDSTRAW "btraw for beds;…"), not an etymology fragment.
      if (after.length > 1 && (/^[a-z]{4,}/.test(after) ? after.slice(0, 60).includes(";") : true)) chosen = closes[0];
    }
    if (chosen < 0) return [p];
    let after = p.slice(chosen + 1).replace(/^[\s.,;:!|}]+/, "");
    if (/^[Il]\.\s+[A-Z]/.test(after)) after = "1. " + after.slice(after.indexOf(".") + 1).trim();
    // A sense numeral that lost its period ("…work.] 1 In gardening…") is still that sense's number.
    else if (/^(\d{1,2})\s+(?=[A-Z])/.test(after)) after = after.replace(/^(\d{1,2})\s+/, "$1. ");
    const head = p.slice(0, chosen + 1).replace(/\s(?:I|l|1)\.\]$/, "]");
    return [head, after];
  });
  // A usage note whose authority the OCR pulled inside its bracket ("[Little used.
  // Arbuthnot.]" for "[Little used.] Arbuthnot.") gives the authority back.
  const unnoted = split.map((p) =>
    p.replace(/\[(?:Little used|Not used|Not in use|[A-Za-z]*lliptical|Obs\.)[^\]]*?\b([A-Z][a-z]+\.)\]/g, (m, auth) => {
      const note = m.slice(1).match(/^[A-Za-z]+(?: [A-Za-z]+)?/)?.[0] ?? "Not used";
      return `[${note}.] ${auth}`;
    }),
  );
  const tidied = unnoted.map(tidy).filter((p) => p.length > 1);
  // Number sense 1 once: the first definitional paragraph after the etymology bracket
  // is sense 1 when the entry has no "1." paragraph of its own. (Bracket splits used
  // to prepend "1." per split, duplicating the numeral when an entry had two splits
  // or an OCR "1." of its own.)
  // Only where the page can have printed it: a later sense is numbered, and the definition starts a line
  // of its own. Webster leaves an only sense unnumbered, and one that runs on from the bracket
  // ("DIG'NIFIED, pp. [See Dignify.] Exalted;" then "2. a. Marked with dignity;").
  const laterSense = tidied.some((p) => /^[2-9]\.\s/.test(p));
  const ownLine = (p) => lines.some((l) => l.trim().replace(/^[^A-Za-z]+/, "").replace(/\s+/g, " ").startsWith(p.slice(0, 12)));
  if (laterSense && !tidied.some((p) => /^1\.\s/.test(p))) {
    for (let i = 1; i < tidied.length; i++) {
      const prev = tidied[i - 1];
      const p = tidied[i];
      const prevBracket = prev.startsWith("[") || (prev.includes("[") && /\]$/.test(prev.trim()));
      if (!prevBracket) continue;
      if (/^\d{1,2}\.\s/.test(p)) break;
      // The candidate must read as a definition, not as an example sentence ("Let us
      // discourse our fortunes. Shak."), a following entry's headword ("EM PL' ASTER,
      // v. t.…"), or an authority fragment: a ";" clause, an article/infinitive
      // opening, or a short definition with a usage note. Leading bracket junk
      // ("|The act of bedewing;…") is stripped before judging.
      const stripped = p.replace(/^[^A-Za-z]+/, "");
      // A long capitalized sentence with no etymology markers is also a definition
      // ("Concern or solicitude respecting some event…"); the length floor keeps short
      // example sentences ("Let us discourse our fortunes. Shak.") out.
      const definitional =
        stripped.includes(";") ||
        /^(?:A|An|The|To)\s/.test(stripped) ||
        /^[A-Z][A-Za-z]{1,20}\.\s*\[/.test(stripped) ||
        (stripped.length >= 60 &&
          /^[A-Z][a-z'’-]+(?:\s+[a-z'’-]+,?){4,}?\./.test(stripped) &&
          !/\b(?:from|allied|probably|supposed|word|sense|name|called|rendered|named|is|was|are|were|has|have|had|been|being)\b/.test(stripped.slice(0, stripped.indexOf("."))));
      if (
        stripped.length >= 9 &&
        /^[A-Z]/.test(stripped) &&
        definitional &&
        ownLine(stripped) &&
        !/^[A-Z][a-z]+\.?$/.test(stripped) &&
        !headwordLike(stripped) &&
        !p.startsWith("[") &&
        !/,\s*(?:n|a|v|adv|pp|ppr)\./.test(stripped.slice(0, 40))
      ) {
        tidied[i] = "1. " + stripped;
        break;
      }
    }
  }
  return finishEntry(restoreSenses(renumberMisreadSenses(tidied)));
}

/**
 * A sense number the OCR misread ("7." for 1, "9." for 2, "1." for 4): Webster numbers senses in
 * order, so a number between k and k + 2 is k + 1, and a first sense followed by "2." is 1.
 */
function renumberMisreadSenses(paras) {
  // A sense number read as a mark ("» A nobleman", "}. An honorary", "'. In Scripture") after
  // numbered senses, where the next number doesn't already follow on: the next number.
  paras = [...paras];
  let last = null;
  paras.forEach((p, i) => {
    const n = p.match(/^(\d{1,2})\.\s/);
    if (n) {
      last = Number(n[1]);
      return;
    }
    const mark = p.match(/^(?:[»}|§*'"]\.|[»}|§])\s+(?=[A-Z])/);
    if (!mark || last === null) return;
    const after = paras.slice(i + 1).find((q) => /^\d{1,2}\.\s/.test(q));
    if (after && Number(after.match(/^\d{1,2}/)[0]) === last + 1) return;
    last += 1;
    paras[i] = `${last}. ` + p.slice(mark[0].length);
  });
  const at = paras.flatMap((p, i) => (/^\d{1,2}\.\s/.test(p) ? [i] : []));
  const num = (i) => Number(paras[i].match(/^(\d{1,2})\./)[1]);
  const nums = at.map(num);
  const out = [...paras];
  at.forEach((i, k) => {
    const prev = nums[k - 1], cur = nums[k], next = nums[k + 1];
    const want = prev !== undefined ? (next === prev + 2 ? prev + 1 : null) : next === 2 ? 1 : null;
    if (want !== null && cur !== want) {
      out[i] = out[i].replace(/^\d{1,2}\./, `${want}.`);
      nums[k] = want;
    }
  });
  return out;
}

const ETYM_WORD = /^(?:Qu|See|Sax|Saxon|L|Lat|Fr|Gr|D|G|Sw|Dan|Russ|It|Sp|Port|Arm|Heb|W|Ir|Eth|Ar|Ch|Chal|Syr|Goth|Sans|Pers|Teut|Eng|Norm|Ice|This|Hence|Whence|It)\b/;
/** Drop an unmatched "]" at the very end (the bracket close appended to a paragraph the definition ran into). */
const dropStrayClose = (s) => {
  let d = 0;
  for (const ch of s) if (ch === "[") d++; else if (ch === "]") d--;
  return d < 0 && s.endsWith("]") ? s.slice(0, -1).trimEnd() : s;
};

/**
 * Last tidy-up of an entry's paragraphs.
 * 1. A numeral standing alone ("1.", a lone "I" line whose sense text went elsewhere) joins
 *    the paragraph after it, or is dropped: on its own it is an empty sense.
 * 2. The reader folds a first paragraph that opens with "[" away as the etymology, so a
 *    definition the OCR ran into it is hidden. Split it out after the bracket's close: a
 *    real "]" followed by a definition ("[L.] In botany, one of…", "[L. abdo…] Having the
 *    power…"), or a garbled close (".^", ".)", ".'", "}") right before a definitional opening
 *    ("[See Burse.) A treasurer…", "Squint' To the corner…"), or a period before an "In
 *    <field>," opening ("…to bind. In Jewish antiquity, a part…").
 */
function finishEntry(paras) {
  const out = [];
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    if (/^\d{1,2}\.$/.test(p)) {
      const next = paras[i + 1];
      if (next && !/^\d{1,2}\.\s/.test(next) && !next.startsWith("[")) {
        out.push(`${p} ${next}`);
        i++;
      }
      continue;
    }
    out.push(p);
  }
  const first = out[0];
  if (!first?.startsWith("[")) return out;
  let d = 0;
  let close = -1;
  for (let j = 0; j < first.length; j++) {
    if (first[j] === "[") d++;
    else if (first[j] === "]" && --d === 0) {
      close = j;
      break;
    }
  }
  let head = null;
  let tail = null;
  if (close > 0 && close < first.length - 1) {
    const after = first.slice(close + 1).replace(/^[\s.,;:!|}]+/, "");
    const word = after.match(/^[A-Za-z]+/)?.[0] ?? "";
    const upperOk = /^[A-Z]/.test(after) && !ETYM_WORD.test(after) && /\s/.test(after.trim());
    // A lowercase run-on is a definition with a damaged opening ("recline as at table."),
    // unless it is more etymology (LORD: "in Saxon, is in like manner written…").
    const lowerOk = /^[a-z]/.test(after) && /\.\s*\]$/.test(first.slice(0, close + 1)) && !/\b(?:Sax|Saxon|L\.|Lat|Fr\.|Gr\.|Heb\.|Teutonic|word|derived)\b/.test(after) && /[.;]/.test(after);
    if (after.length >= 8 && word.length >= 2 && (upperOk || lowerOk)) {
      head = first.slice(0, close + 1);
      tail = after;
    }
  } else {
    const garbled = /(?<=[a-z])(\.?)(?:\^|'?\)|'|\}|1)\s+(?=(?:The|A|An|To|That|In|Having|Being|Any|One|Pertaining|Relating|Belonging|Of)\s|[A-Z][a-z]+(?:,?\s+[a-z]+){0,3}\s*;)/.exec(first);
    const field = /(?<=[a-z]\.)\s+(?=In\s+[A-Za-z'’^]+(?:\s+[a-z]+)?\s*,)/.exec(first);
    const m = [garbled, field].filter(Boolean).sort((x, y) => x.index - y.index)[0];
    if (m && m.index < 300) {
      head = m === garbled ? first.slice(0, m.index) + (m[1] || "") + "]" : first.slice(0, m.index) + "]";
      tail = first.slice(m.index + m[0].length).trim();
    }
  }
  if (head === null || !tail || tail.length < 8) return out;
  // The bracket goes on past the split point (an unmatched "]" before the tail's end:
  // "[L. supra and] folium, a leaf.] In botany…"): the etymology is not over yet.
  let td = 0;
  for (const ch of tail.slice(0, -1)) if (ch === "[") td++; else if (ch === "]" && --td < 0) return out;
  // "In Spanish, formerly embargo signified…" is more etymology, not a definition.
  if (/^(?:The\s+(?:Latin|Greek|French|Saxon|Welsh|word|primary|radical|original|sense|root)\b|In\s+(?:this|the)\s+word\b|In\s+elements\b)/.test(tail)) return out;
  if (/^In\s+(?:Spanish|French|Persic|Persian|Welsh|Latin|Greek|Saxon|Hebrew|Arabic|German|Dutch|Italian|Danish|Swedish|Russian|Irish|Armenian|Gothic|English|Portuguese|Chaldee|Syriac|Ethiopic|Sanscrit|Hindoo|Celtic|Teutonic|Norman|Gaelic|Erse|Cornish)\b/.test(tail)) return out;
  return [head.trim(), dropStrayClose(tail), ...out.slice(1)];
}

/**
 * Restore sense numbers the OCR lost, only where a later numeral confirms an internal gap
 * (senses 1, 3, 4, 7, 8 in LOST confirm 2, 5, 6 are missing). The run-together text between
 * the numbered senses is split at definitional boundaries — ". " or "; " followed by a
 * capitalized clause containing ";" soon after ("…lost book. Ruined; destroyed…"), or a
 * lowercase word running into a capitalized one with its period lost ("…argument Alienated;…").
 * Restoration fires only when the boundaries found account for exactly the missing numerals;
 * otherwise the text is left as is (no invented numerals, no guessed boundaries).
 */
function restoreSenses(paras) {
  const numOf = (p) => {
    const m = p.match(/^(\d{1,2})\.\s/);
    return m ? Number(m[1]) : null;
  };
  // Definitional boundary positions in a text, outside bracket spans (masked to spaces).
  const boundaries = (text) => {
    const masked = text.replace(/\[[^\]]*\]/g, (s) => " ".repeat(s.length));
    const out = [];
    let m;
    // Commas inside the clause are allowed ("Liberty, in metaphysics, as opposed to
    // necessity;…"): without them that boundary is missed and the numeral lands mid-sense.
    const re1 = /[.;]\s+(?=[A-Z][a-z'’-]+,?(?:\s+[a-z'’-]+,?){0,6}?\s*;)/g;
    while ((m = re1.exec(masked))) out.push({ at: m.index + m[0].length, lostPeriod: false });
    const re2 = /(?<=\b[a-z]{3,}\s)(?=[A-Z][a-z][a-z'’-]+\s*;)/g;
    while ((m = re2.exec(masked))) {
      out.push({ at: m.index, lostPeriod: true });
      re2.lastIndex++; // zero-width match: advance by hand
    }
    // "…; a stupid I'ellow;…" is a synonym list awaiting its noun, not a sense boundary:
    // an article + adjective immediately before the boundary means the clause continues.
    return out
      .sort((x, y) => x.at - y.at)
      .filter((b, i, arr) => i === 0 || b.at !== arr[i - 1].at)
      .filter((b) => !/\b(?:a|an|the)\s+[a-z'’-]+$/i.test(masked.slice(Math.max(0, b.at - 30), b.at).trim()));
  };
  const segments = (text) => {
    const segs = [];
    let prev = 0;
    for (const b of boundaries(text)) {
      let seg = text.slice(prev, b.at).trim();
      if (b.lostPeriod && seg && !/[.;:!?]$/.test(seg)) seg += ".";
      if (seg) segs.push(seg);
      prev = b.at;
    }
    const last = text.slice(prev).trim();
    if (last) segs.push(last);
    return segs;
  };
  // A segment reads as a definition when a ";" comes early and, before it, there is no
  // sentence end, no capitalized word after the first (a quotation or authority name),
  // no finite verb ("The woody plants consist of…"), and no first-person example opening
  // ("We prepare ground…"). Those are examples or elaborations, not fresh senses.
  const isDefinitional = (s) => {
    if (s.length < 12 || !s.slice(0, 80).includes(";")) return false;
    const head = s.slice(0, s.indexOf(";"));
    if (/[.!?]\s/.test(head)) return false;
    if (/\s[A-Z][a-z]/.test(head)) return false;
    if (/^(?:We|I)\s/.test(s)) return false;
    if (/\b(?:consist|consists|contains|comprises|includes|is|are|was|were|has|have)\b/.test(head)) return false;
    return true;
  };

  const out = [];
  let i = 0;
  while (i < paras.length) {
    const a = numOf(paras[i]);
    if (a === null) {
      out.push(paras[i]);
      i++;
      continue;
    }
    let j = i + 1;
    let b = null;
    while (j < paras.length) {
      const n = numOf(paras[j]);
      if (n !== null) {
        b = n;
        break;
      }
      j++;
    }
    if (b === null || b <= a + 1) {
      out.push(paras[i]);
      i++;
      continue;
    }
    const missing = [];
    for (let n = a + 1; n < b; n++) missing.push(n);
    const segs = segments(paras[i].replace(/^\d{1,2}\.\s/, ""));
    let blocked = false;
    for (let k = i + 1; k < j; k++) {
      if (paras[k].startsWith("[")) blocked = true;
      else segs.push(...segments(paras[k]));
    }
    const definitional = segs.slice(1).every(isDefinitional);
    if (!blocked && definitional && segs.length === missing.length + 1) {
      // OCR often left a readable numeral (".3.", "•38.", ":I2.") that restoration would
      // otherwise duplicate: strip a leading/trailing garbled numeral token whose digits
      // (I read as 1) equal the restored number.
      const digitsOf = (tok) => {
        const d = tok.replace(/[^0-9I]/g, "").replace(/I/g, "1");
        return d ? Number(d) : null;
      };
      const clean = segs.map((s, idx) => {
        if (idx === 0) return s;
        const n = missing[idx - 1];
        const lead = s.match(/^(\S{1,6})\s+/);
        return lead && digitsOf(lead[1]) === n && /[^A-Za-z]/.test(lead[1]) ? s.slice(lead[0].length) : s;
      });
      for (let idx = 0; idx < missing.length; idx++) {
        const trail = clean[idx].match(/\s(\S{1,6})$/);
        if (trail && digitsOf(trail[1]) === missing[idx] && /[^A-Za-z]/.test(trail[1])) clean[idx] = clean[idx].slice(0, clean[idx].length - trail[0].length).trim();
      }
      out.push(`${a}. ${clean[0]}`);
      missing.forEach((n, idx) => out.push(`${n}. ${clean[idx + 1]}`));
      i = j;
    } else {
      out.push(paras[i]);
      i++;
    }
  }
  // Senses whose numerals the OCR destroyed outright leave no confirming gap, so no
  // numeral may be invented — but a paragraph break at a clear definitional boundary
  // still separates them. Split an unnumbered paragraph only when every following
  // segment reads as a definition and the text before the first boundary is finished
  // sense material (an authority citation, or itself definitional).
  return out.flatMap((p) => {
    if (numOf(p) !== null || p.startsWith("[") || p.length <= 120) return [p];
    const segs = segments(p);
    if (segs.length < 2 || !segs.slice(1).every(isDefinitional)) return [p];
    if (!/\b[A-Z][a-z]+\.$/.test(segs[0]) && !isDefinitional(segs[0])) return [p];
    return segs;
  });
}

function tidy(s) {
  return s
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,;:.?!\]\)])/g, "$1")
    .replace(/([\[(])\s+/g, "$1")
    .replace(/\[(?:JVot|Xot|Abi|Noi|IVot)\b/g, "[Not")
    .trim();
}

// 3. OCR word repair: see scripts/lib/ocr-repair.mjs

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

/** Words a damaged headword may stand for: surest the headwords both readings have and words in use. */
async function headLexicon(scripture) {
  const seen = new Map();
  const doubt = (w, d) => seen.set(w, Math.min(d, seen.get(w) ?? 9));
  const [ours, theirs] = [await rawEntries(SOURCE, false), SOURCE === "best" ? await rawEntries("archive-pages", false) : []];
  const both = new Set(theirs.map((e) => e.key));
  const uses = new Map();
  for (const e of [...ours, ...theirs]) {
    doubt(e.key, 1);
    for (const l of e.lines) for (const w of l.toLowerCase().match(/[a-z]+/g) ?? []) uses.set(w, (uses.get(w) ?? 0) + 1);
  }
  for (const e of ours) if (both.has(e.key)) doubt(e.key, 0);
  for (const [w, n] of uses) if (w.length > 2 && n >= 4) doubt(w, n >= 12 ? 0 : 0.3);
  for (const w of scripture.keys()) doubt(w, 0);
  for (const w of LOST_HEADWORDS) doubt(w, 0);
  return Object.assign(makeLexicon(seen), { uses });
}

const { counts: scripture, names } = await scriptureWords();
const lexicon = await headLexicon(scripture);
const raw = await rawEntries(SOURCE, true, lexicon);
if (LIST_UNRESOLVED) {
  writeJson(LIST_UNRESOLVED, unresolved);
  process.exit(0);
}
// The Archive's reading of the same pages, when ours was used: a second witness for headwords.
const archiveRaw = SOURCE === "best" && pageUse.has("ours") ? await rawEntries("archive-pages", false, lexicon) : [];
const archiveKeys = new Set(archiveRaw.map((e) => e.key));

// How often each word occurs in the OCR text: used to tell real words from misreadings.
const freq = new Map();
const capFreq = new Map();
for (const e of raw)
  for (const l of e.lines) {
    for (const w of l.toLowerCase().match(/[a-z]+/g) ?? []) freq.set(w, (freq.get(w) ?? 0) + 1);
    for (const w of l.match(/\b[A-Z][a-z]+\b/g) ?? []) capFreq.set(w, (capFreq.get(w) ?? 0) + 1);
  }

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
  // A damaged headword is a one-off; a word the text uses elsewhere is real, and so is one read off the page.
  if (e.confirmed || scripture.has(e.key) || (freq.get(e.key) ?? 0) > 0) continue;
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

// A headword whose stress mark the OCR read as a space ("CONFRATER NITY", "ACCESS IBLE") became a
// two-part key: joined when one part is no word and the joined word is one the text uses or the
// Archive's reading has as a headword.
// (SEA-BAT and LION'S-FOOT are made of words and stay.)
{
  const word = (w) => (freq.get(w) ?? 0) >= 2 || scripture.has(w);
  for (const e of [...raw, ...archiveRaw]) {
    if (e.confirmed || !e.key.includes("-")) continue;
    // …and one part of a compound: "bri-dle-hand", "he-art-deep" (HE'ART)
    const parts = e.key.split("-").filter(Boolean);
    for (let i = 0; parts.length > 2 && i + 1 < parts.length; i++) {
      const pair = parts[i] + parts[i + 1];
      if (word(pair) && (pair === "heart" || !word(parts[i]) || !word(parts[i + 1]))) parts.splice(i, 2, pair);
    }
    if (parts.join("-") !== e.key) {
      if (process.env.SHOW_RENAMES) console.log(`  rename ${e.key} -> ${parts.join("-")} (split at the stress mark)`);
      e.key = parts.join("-");
      e.word = e.key.toUpperCase();
      renamed++;
      if (parts.length > 1) continue;
    }
    const joined = e.key.replace(/-/g, "");
    if (!e.key.split("-").filter(Boolean).every(word) && (word(joined) || archiveKeys.has(joined))) {
      if (process.env.SHOW_RENAMES) console.log(`  rename ${e.key} -> ${joined} (split at the stress mark)`);
      e.key = joined;
      e.word = e.word.replace(/ /g, "");
      renamed++;
    }
  }
}

// Webster prints a barred C, which Tesseract reads as "E" ("ACOUS'TIE", "DESERIBE") or as "€C"
// ("€CU'BIT", so "ccubit"). A headword the text never uses is renamed when turning an "e" (or two)
// into "c", or "cc" into "c", makes a word the definitions use (and only one such word).
{
  // "glect" is counted only as the end of a "neg-lect" broken at a line end: not a word
  const tail = (k) => ["ne", "re", "de", "in", "un", "en", "se", "con", "com", "pro", "dis", "ex"].some((p) => (freq.get(p + k) ?? 0) > (freq.get(k) ?? 0));
  const known = (k) => scripture.has(k) || archiveKeys.has(k) || ((freq.get(k) ?? 0) >= 2 && !tail(k));
  const swaps = (k) => {
    const out = [];
    for (let i = k.indexOf("cc"); i >= 0; i = k.indexOf("cc", i + 1)) out.push(k.slice(0, i) + k.slice(i + 1));
    const es = [...k].flatMap((ch, i) => (ch === "e" ? [i] : []));
    for (const i of es) out.push(k.slice(0, i) + "c" + k.slice(i + 1));
    for (const i of es) for (const j of es) if (j > i) out.push(k.slice(0, i) + "c" + k.slice(i + 1, j) + "c" + k.slice(j + 1));
    return out;
  };
  for (const e of raw) {
    if (e.confirmed || scripture.has(e.key) || (freq.get(e.key) ?? 0) > 0) continue;
    // CHEEKED and DIETED are real words built on CHEEK and DIET, not damaged "checked", "dicted"
    if (lemmaCandidates(e.key, { strict: true }).some((c) => c !== e.key && known(c))) continue;
    const hits = [...new Set(swaps(e.key))].filter((c) => c !== e.key && known(c) && order(c) === order(e.key));
    if (hits.length !== 1) continue;
    if (process.env.SHOW_RENAMES) console.log(`  rename ${e.key} -> ${hits[0]} (barred C)`);
    e.key = hits[0];
    e.word = hits[0].toUpperCase();
    renamed++;
  }
}

// A damaged headword the confusions above miss ("boqk", "bosoim", "admontsh", "accept-ance" from
// "ACCEPT' ANCE") is renamed to a scripture word with no entry yet when the spelling is one edit
// away (two for longer words the entry uses twice) and the entry's own text uses that word: the
// definition of BOSOM says "bosom". Inflections of the key stay (BOOKED is not "book").
const editDistance = (a, b) => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};
const ALIKE = ["aeocsu", "iltfjr", "hbk", "nmu", "vyw", "gqy", "pq", "dl"];
/** Same length, and every differing letter an OCR look-alike ("dilitient" / "diligent"). */
const alikeOnly = (a, b) => a.length === b.length && [...a].every((ch, i) => ch === b[i] || ALIKE.some((g) => g.includes(ch) && g.includes(b[i])));
{
  const keys = new Set(raw.map((e) => e.key));
  const uncovered = new Set();
  for (const w of scripture.keys()) {
    if (names.has(w) || w.length < 3 || lemmaCandidates(w).some((c) => keys.has(c))) continue;
    uncovered.add(w);
    // The base form is the better name ("members" -> MEMBER), when it is a scripture word too.
    for (const c of lemmaCandidates(w, { strict: true })) if (c !== w && scripture.has(c) && !keys.has(c)) uncovered.add(c);
  }
  const byFirst = new Map();
  for (const w of uncovered) byFirst.set(w[0], [...(byFirst.get(w[0]) ?? []), w]);
  for (const e of raw) {
    if (e.confirmed || scripture.has(e.key) || (freq.get(e.key) ?? 0) > 0) continue;
    if (lemmaCandidates(e.key, { strict: true }).some((c) => c !== e.key && keys.has(c))) continue; // CONDITING from CONDITE
    const flat = e.key.replace(/-/g, "");
    const body = e.lines.join(" ").toLowerCase().slice(0, 4000);
    const opening = body.replace(/\[[^\]]*\]?/g, " ").replace(/\s+/g, " ").replace(/^[^a-z]+/, "").slice(0, 60);
    const uses = (w) => (body.match(new RegExp(String.raw`\b${w}\b`, "g")) ?? []).length;
    const hits = [];
    for (const w of byFirst.get(flat[0]) ?? []) {
      if (lemmaCandidates(e.key).includes(w) || lemmaCandidates(w).includes(e.key)) continue;
      const d = flat === w ? 0 : editDistance(flat, w);
      // A letter added or dropped at the end makes another real word (MINSTRELSY, TREEN).
      if (flat.length !== w.length && (flat.startsWith(w) || w.startsWith(flat))) continue;
      // A definition that opens with the word defines it as a synonym ("RELIVE, To revive;").
      if (opening.includes(w)) continue;
      const u = uses(w);
      if (u >= 1 && (d <= 1 || (d === 2 && w.length >= 6 && u >= 2 && alikeOnly(flat, w)))) hits.push([w, d, u]);
    }
    hits.sort((a, b) => a[1] - b[1] || b[2] - a[2]);
    if (!hits.length || (hits[1] && hits[1][1] === hits[0][1])) continue;
    const [w] = hits[0];
    if (process.env.SHOW_RENAMES) console.log(`  rename ${e.key} -> ${w} (text uses it)`);
    keys.add(w);
    uncovered.delete(w);
    e.key = w;
    e.word = w.toUpperCase();
    renamed++;
  }
}

// A page whose text came from our OCR can still have garbled a headword the Archive read well
// ("ALL. C HEE'RING" for ALL-CHEERING): add the Archive's entry for any real word (each part used
// in the definitions or the scriptures) that our text has no entry for.
let restored = 0;
{
  const have = new Set(raw.map((e) => e.key));
  const real = (k) => k.split("-").every((w) => w.length > 1 && ((freq.get(w) ?? 0) >= 2 || scripture.has(w)));
  for (const e of archiveRaw) if (!real(e.key) && real(barredEnding(e.key))) e.key = barredEnding(e.key);
  // …or ours has it under a misread headword ("chimtecally" for CHIMICALLY). The two readings of one
  // entry, told by their opening words, are filed under whichever headword is the better spelling.
  const spelling = makeSpelling([...scripture.keys(), ...[...freq].filter(([, n]) => n >= 5).map(([w]) => w)]);
  // A real word, or one built on it (MOSSED), keeps its name.
  const sound = (k) => real(k) || (!k.includes("-") && lemmaCandidates(k, { strict: true }).some((c) => c !== k && real(c)));
  const partly = (k) => k.includes("-") && !real(k); // "polar-ized": a hyphen that isn't Webster's
  const built = (k) => /(?:ing|ed|ly|ness)$/.test(k) && sound(k);
  // INCONSISTENCE and INCONSISTENCY, CONTEXTURE and CONTEXTURAL are two words, not two readings of one.
  const ENDINGS = new Set(["", "e", "y", "al", "ed", "er", "or", "ly", "s", "es"]);
  const kin = (a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i >= 4 && ENDINGS.has(a.slice(i)) && ENDINGS.has(b.slice(i));
  };
  const improves = (from, to) => {
    if (partly(to) || to.length < 3 || scripture.has(from)) return false;
    const [was, would] = [freq.get(from) ?? 0, freq.get(to) ?? 0];
    // Only the barred C differs, misread in the text too ("heroie", "transeript").
    if (from !== to && from.replace(/c/g, "e") === to.replace(/c/g, "e") && real(to) && would > 2 * was) return true;
    if (sound(from) || to.startsWith(from) || (from.replace(/-/g, "") === to.replace(/-/g, "") && !partly(from))) return false;
    // The text uses the headword as it stands (TOMBAC, VENDUE): only a far more common word replaces it.
    if (was && was * 5 > would) return false;
    if (real(to) && would >= 5) return true;
    if (real(to) || built(to) || (would && !was)) return spelling(to) >= spelling(from) || partly(from);
    return (partly(from) && spelling(to) >= 2) || (spelling(from) < 0 && spelling(to) >= 3);
  };
  const start = (e) => words(e.lines.join(" ").slice(0, 160)).filter((w) => w.length > 2).slice(0, 14);
  const byStart = new Map();
  for (const e of raw) byStart.set(e.key.slice(0, 2), [...(byStart.get(e.key.slice(0, 2)) ?? []), e]);
  const byEnd = new Map();
  for (const e of raw) byEnd.set(e.key.slice(-4), [...(byEnd.get(e.key.slice(-4)) ?? []), e]);
  const agree = (a, b) => a.length >= 2 && b.length >= 2 && a.filter((w) => b.includes(w)).length >= 0.6 * Math.max(new Set(a).size, new Set(b).size);
  const twin = (e) => {
    const theirs = start(e);
    // The cut between columns took the first letters ("ickapack" for PICKAPACK).
    const cut = (byEnd.get(e.key.slice(-4)) ?? []).find((o) => o.key.length >= 4 && [1, 2].includes(e.key.length - o.key.length) && e.key.endsWith(o.key) && agree(start(o), theirs));
    if (cut) return cut;
    return (byStart.get(e.key.slice(0, 2)) ?? []).find((o) => {
      if (o.key === e.key || Math.abs(o.key.length - e.key.length) > 3) return false;
      const apart = editDistance(o.key, e.key);
      if (apart > 3 || kin(o.key, e.key)) return false;
      // One look-alike letter apart and unpronounceable ("axtllary"): no need for the text to agree.
      if (apart === 1 && spelling(o.key) < 0 && real(e.key)) return true;
      return agree(start(o), theirs);
    });
  };
  // A word the text hardly uses is restored only if ours has no entry a letter or two away.
  const near = (k) => (byStart.get(k.slice(0, 2)) ?? []).some((o) => Math.abs(o.key.length - k.length) <= 2 && !kin(o.key, k) && editDistance(o.key, k) <= 2);
  // A second entry for a word ours has (SEAT, n. beside SEAT, v.): added when its part of speech is
  // missing and none of ours opens like it.
  const ownEntries = new Map();
  for (const e of raw) ownEntries.set(e.key, [...(ownEntries.get(e.key) ?? []), e]);
  for (const e of archiveRaw) {
    const own = ownEntries.get(e.key);
    if (!own || !e.pos || !real(e.key) || start(e).length < 4) continue;
    if (own.some((o) => !o.pos || o.pos.replace(/\W/g, "") === e.pos.replace(/\W/g, "") || start(o).filter((w) => start(e).includes(w)).length >= 3)) continue;
    if (process.env.SHOW_RENAMES) console.log(`  restored ${e.key} ${e.pos} beside ${own.map((o) => o.pos).join(" ")}`);
    raw.push(e);
    restored++;
  }
  for (const e of archiveRaw) {
    if (have.has(e.key)) continue;
    const same = twin(e);
    const better = same && !same.confirmed && improves(same.key, e.key);
    if (same && !better) {
      if (!real(e.key) || !real(same.key)) continue;
    }
    if (better) {
      if (process.env.SHOW_RENAMES) console.log(`  rename ${same.key} -> ${e.key} (the Archive's reading)`);
      same.key = e.key;
      same.word = e.word;
      renamed++;
    } else if (real(e.key) || (!e.key.includes("-") && spelling(e.key) >= 3 && (built(e.key) || freq.has(e.key)) && !near(e.key))) {
      if (process.env.SHOW_RENAMES) console.log(`  restored ${e.key}`);
      raw.push(e);
      restored++;
    } else continue;
    have.add(e.key);
  }
}

const { repair, fixes, stats, sample, probe } = makeRepairer({
  // Real words whose entries the scan lost still count as words, so their split or misread forms repair.
  headwords: new Set([...raw.map((e) => e.key), ...LOST_HEADWORDS]),
  scripture,
  names,
  ocrFreq: freq,
  capFreq,
  lemmas: lemmaCandidates,
});

// PROBE=word,word prints what the multi-slip repair makes of each word, then stops (for tuning).
if (process.env.PROBE) {
  for (const w of process.env.PROBE.split(",")) console.log(probe(w));
  process.exit(0);
}

const byKey = new Map();
const fixed = new Map(); // key -> finds of scripts/lib/dict-fixes.mjs that matched nothing yet
let posRecovered = 0;
let fixedTextCount = 0;
for (const e of raw) {
  if (!e.pos && e.lines?.length) {
    const r = recoverPos(e.lines[0]);
    if (r) {
      e.pos = r.pos;
      e.lines = r.rest ? [r.rest, ...e.lines.slice(1)] : e.lines.slice(1);
      posRecovered++;
    }
  }
  const repaired = websterParagraphs(paragraphs(e.lines).map((para) => repair(para, e.key)), () => fixedTextCount++);
  const result = applyDictFixes(e.key, repaired);
  const p = result.paras;
  const before = fixed.get(e.key);
  fixed.set(e.key, before ? before.filter((f) => result.stale.includes(f)) : result.stale);
  if (!p.length && !e.pos) continue;
  const entry = { h: e.word, ...(e.pos ? { pos: e.pos } : {}), p };
  const list = byKey.get(e.key) ?? [];
  // Some pages were scanned twice; keep one copy of an entry.
  // (letters only: the two copies' OCR can differ in a stray mark, "'To domineer").
  const opening = (q) => (q ?? "").replace(/[^A-Za-z]/g, "").slice(0, 30);
  if (list.some((x) => x.pos === entry.pos && opening(x.p[0]) === opening(p[0]))) continue;
  list.push(entry);
  byKey.set(e.key, list);
}

// A hand correction that matched nothing means the entry changed under it: fix the table.
const stale = [...fixed].flatMap(([k, finds]) => finds.map((f) => `${k}: ${f}`));
const unknownKeys = Object.keys(DICT_FIXES).filter((k) => !byKey.has(k));
if (stale.length || unknownKeys.length) throw new Error(`Stale fixes in scripts/lib/dict-fixes.mjs:\n  ${[...stale, ...unknownKeys.map((k) => `${k}: no such entry`)].join("\n  ")}`);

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
if (pageUse.has("archive file") && SOURCE !== "archive")
  console.warn("\nWARNING: data/raw/webster1828/pages/ is missing, so this is the Archive's OCR alone. The committed\n" +
    "dictionary is built from our own OCR of the pages (scripts/ocr/webster_ocr.py): don't commit this build.\n");
console.log(`Text from: ${[...pageUse].map(([k, n]) => `${k} ${n.toLocaleString()}`).join(", ")}${pageUse.has("archive file") ? "" : " pages"}${restored ? `; ${restored.toLocaleString()} entries our OCR lost restored from the Archive's` : ""}`);
console.log(`${raw.length.toLocaleString()} entries, ${byKey.size.toLocaleString()} headwords, ${shards.size} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
if (answered) console.log(`Headwords read off the scans by hand (${ANSWERS}): ${answered}`);
if (staleAnswers.length) console.warn(`WARNING: ${staleAnswers.length} of those answers no longer find their line; answer them again with npm run headwords:find, then npm run headwords:\n  ${staleAnswers.join("\n  ")}`);
const st = stats();
if (process.env.SHOW_FIXES) console.log(`Sample of repairs:\n  ${sample().join(" | ")}`);
console.log(`OCR words repaired: ${fixes().toLocaleString()}, damaged headwords renamed: ${renamed}, lost headwords recovered by their place: ${rescued.rescued.toLocaleString()}, misread ones corrected: ${rescued.reordered.toLocaleString()}`);
console.log(`Parts of speech recovered: ${posRecovered.toLocaleString()}, fixed text repaired (s as z., Encyc., Shak., end periods): ${fixedTextCount.toLocaleString()}`);
console.log(`Unrecognized words in definitions: ${pct(st.unknownBefore, st.tokens)} before repair, ${pct(st.unknownAfter, st.tokens)} after (${st.tokens.toLocaleString()} words)`);
const common = scripture.size - names.size;
console.log(`Scripture words with a definition: ${covered.toLocaleString()} of ${common.toLocaleString()} (${pct(covered, common)}), ${pct(coveredUses, totalUses)} of all word uses; ${names.size.toLocaleString()} proper names skipped (${nameHits} defined)`);
missing.sort((a, b) => b[1] - a[1]);
console.log(`Most frequent words without one: ${missing.slice(0, 40).map(([w, n]) => `${w}(${n})`).join(" ")}`);
