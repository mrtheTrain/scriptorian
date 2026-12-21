// Measures OCR error classes in the generated dictionary (public/dictionary/*.json) so repair
// work can be judged by before/after counts instead of impressions. Read-only: it never writes
// to the dictionary. Run `npm run dict:build` first, then `node scripts/measure-dict-errors.mjs`
// (add `--json` for machine-readable output).
//
// Vocabulary: a word counts as known when it is a headword, a scripture word, or a strict
// inflection of a headword (the same test the repairer uses). Words the dictionary text itself
// repeats (3+ times) are treated as real vocabulary too, mirroring the repairer's "recurring
// words are real" rule, so rare-but-real Webster words do not inflate the unknown counts.
// Etymology brackets are excluded from the word-level classes (the repairer never touches
// them); the structural classes (sense gaps, bracket-open starts) look at whole entries.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { lemmaCandidates, words } from "./lib/words.mjs";
import { segmentsOf } from "./lib/ocr-repair.mjs";

const DICT_DIR = "public/dictionary";
const SCRIPTURE_DIR = "public/scriptures";
const JSON_OUT = process.argv.includes("--json");
// `--sample N`: print N random unknown words with their context (for hunting error patterns).
const SAMPLE = Number(process.argv[process.argv.indexOf("--sample") + 1]) || 0;

// ---------------------------------------------------------------------------------------------
// Load the dictionary and the scripture vocabulary

const entries = []; // { key, h, pos, p }
const headwords = new Set();
for (const f of (await readdir(DICT_DIR)).filter((f) => f.endsWith(".json") && f !== "forms.json").sort()) {
  const shard = JSON.parse(await readFile(join(DICT_DIR, f), "utf8"));
  for (const [key, list] of Object.entries(shard)) {
    headwords.add(key);
    for (const e of list) entries.push({ key, ...e });
  }
}

const scripture = new Map();
for (const vol of await readdir(SCRIPTURE_DIR, { withFileTypes: true })) {
  if (!vol.isDirectory()) continue;
  for (const f of await readdir(join(SCRIPTURE_DIR, vol.name))) {
    const book = JSON.parse(await readFile(join(SCRIPTURE_DIR, vol.name, f), "utf8"));
    for (const ch of book.chapters)
      for (const v of ch.verses) for (const w of words(v)) scripture.set(w, (scripture.get(w) ?? 0) + 1);
  }
}

// Reader weight of each headword: how many scripture word uses open it (the reader's lookup:
// the first lemma candidate with an entry, as in build-webster1828.mjs).
const lowercaseScripture = new Set();
for (const vol of await readdir(SCRIPTURE_DIR, { withFileTypes: true })) {
  if (!vol.isDirectory()) continue;
  for (const f of await readdir(join(SCRIPTURE_DIR, vol.name))) {
    const book = JSON.parse(await readFile(join(SCRIPTURE_DIR, vol.name, f), "utf8"));
    for (const ch of book.chapters) for (const v of ch.verses) for (const w of v.match(/\b[a-z][a-z'’-]*/g) ?? []) lowercaseScripture.add(w.replace(/’/g, "'"));
  }
}
const readerWeight = new Map();
for (const [w, n] of scripture) {
  if (!lowercaseScripture.has(w)) continue; // names
  const hit = lemmaCandidates(w).find((c) => headwords.has(c));
  if (hit) readerWeight.set(hit, (readerWeight.get(hit) ?? 0) + n);
}

// Output frequency of every lowercase word outside brackets, plus capitalized-word frequency.
// The repairer's own bracket spans (depth-aware): an unclosed "[" mid-definition shields only its
// word, so a lost "]" can't hide the text up to some later bracket's "]".
const stripBrackets = (text) => segmentsOf(text).map((s) => (s.bracket ? " " : s.text)).join("");
// The text checked for words: outside brackets, and without the respelling that opens an entry
// ("bek'n.", "s as z. kuz'n."), which is no word either.
const wordText = (p, i) => stripBrackets(i === 0 ? p.replace(/^(s as z\. )?[a-z]+'[a-z']*[.,](?=\s|$)/, "$1") : p);
const bracketSpans = (text) => segmentsOf(text).filter((s) => s.bracket).map((s) => s.text);
const outFreq = new Map();
const capFreq = new Map();
for (const e of entries)
  for (const [pi, p] of e.p.entries()) {
    const text = wordText(p, pi);
    for (const w of text.toLowerCase().match(/[a-z]+/g) ?? []) outFreq.set(w, (outFreq.get(w) ?? 0) + 1);
    for (const w of text.match(/\b[A-Z][a-z]+\b/g) ?? []) capFreq.set(w, (capFreq.get(w) ?? 0) + 1);
  }

const baseKnown = (w) => headwords.has(w) || scripture.has(w) || lemmaCandidates(w, { strict: true }).some((c) => headwords.has(c));
// Possessives of known words ("seamen's", "o'clock") are not errors, so measurement knows them.
const known = (w) =>
  baseKnown(w) ||
  (outFreq.get(w) ?? 0) >= 3 ||
  baseKnown(w.replace(/'s$/, "")) ||
  baseKnown(w.replace(/mens$/, "man").replace(/men$/, "man")) ||
  lemmaCandidates(w).some((c) => baseKnown(c));
const common = (w) => baseKnown(w) && (outFreq.get(w) ?? 0) >= 20;
const common2 = (w) => baseKnown(w) && ((scripture.get(w) ?? 0) >= 20 || (outFreq.get(w) ?? 0) >= 100);

// ---------------------------------------------------------------------------------------------
// Error classes. Each records a count and a few examples ("key: …context…").

const classes = new Map();
const record = (name, example) => {
  const c = classes.get(name) ?? { count: 0, examples: [] };
  c.count++;
  if (example && c.examples.length < 10) c.examples.push(example);
  classes.set(name, c);
};
const ctx = (text, index, len = 0) => {
  const from = Math.max(0, index - 25);
  return `…${text.slice(from, index + len + 25).replace(/\s+/g, " ")}…`;
};

// Distinct one-off unknown words, for the pattern hunt.
const unknownWords = new Map(); // word -> { n, key }
const splitPairs = new Map(); // "con nection" -> { n, joined, key }
const joinedWords = new Map(); // "allthy" -> { n, split, key }
const echoCandidates = new Map(); // "tost (in lost)" -> n

const ALIKE = ["aeocsu", "iltfjr", "hbk", "nmu", "vyw", "gqy", "pq", "dl"];
const looksAlike = (a, b) => a === b || ALIKE.some((g) => g.includes(a) && g.includes(b));
/** One look-alike substitution turns `a` into `b` (same length). */
const oneAlikeSub = (a, b) => {
  if (a.length !== b.length || a === b) return false;
  let diffs = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (!looksAlike(a[i], b[i])) return false;
    if (++diffs > 1) return false;
  }
  return diffs === 1;
};

let readerWeighted = 0; // unknown tokens x scripture uses that open their entry
const sampleBag = [];
let bracketWords = 0;
const bracketUnknown = new Map();
// English inside etymology brackets: a lowercase word that is not right after a language
// abbreviation ("Sax. treowth" is an etymon) and that one classic misreading turns into a
// common English word ("diflerent", "tlie", "olthe"). Readers open the etymology too.
const BRACKET_CONFUSIONS = [["li", "h"], ["tl", "th"], ["fl", "ff"], ["rn", "m"], ["ii", "u"], ["ii", "n"], ["cl", "d"], ["l", "f"], ["c", "e"], ["e", "c"]];
const AUTHORITIES = new Set(["shak", "dryden", "milton", "pope", "locke", "bailey", "spenser", "boyle", "addison", "swift", "bacon", "newton", "watts", "south", "tillitson", "arbuthnot", "temple", "knolles", "clarendon", "howell", "denham", "waller", "prior", "gay", "thomson", "young", "cowley", "butler", "hamond"]);

for (const e of entries) {
  // Structural classes ---------------------------------------------------
  const senseNumbers = [];
  let depth = 0;
  e.p.forEach((p, i) => {
    const startsOpen = depth > 0;
    const num = p.match(/^(\d{1,2})\.\s/);
    if (num) senseNumbers.push(Number(num[1]));
    if (startsOpen) record("paragraphStartsInsideOpenBracket", `${e.key}: ${ctx(p, 0, 20)}`);
    if (startsOpen && num) record("senseStartsInsideOpenBracket", `${e.key}: ${ctx(p, 0, 20)}`);
    if (i > 0 && /^[a-z]/.test(p)) record("paragraphStartsLowercase", `${e.key}: ${ctx(p, 0, 20)}`);
    for (const ch of p) {
      if (ch === "[") depth++;
      else if (ch === "]") depth = Math.max(0, depth - 1);
    }
  });
  if (senseNumbers.length) {
    const present = new Set(senseNumbers);
    const max = Math.max(...senseNumbers);
    const min = Math.min(...senseNumbers);
    // Webster often leaves the first sense unnumbered, so only gaps between the first and last
    // numbered senses are errors; numbering that starts above 1 is counted separately.
    if (min > 1) record("senseNumberingStartsAboveOne", `${e.key}: senses ${senseNumbers.join(",")}`);
    for (let n = min + 1; n < max; n++) if (!present.has(n)) record("senseNumberGaps", `${e.key}: senses ${senseNumbers.join(",")} (missing ${n})`);
    const dupes = senseNumbers.filter((n, i) => senseNumbers.indexOf(n) !== i);
    for (const d of new Set(dupes)) record("senseNumberDuplicates", `${e.key}: senses ${senseNumbers.join(",")} (duplicated ${d})`);
  }

  // English misreadings inside brackets -----------------------------------
  for (const p of e.p)
    for (const br of bracketSpans(p))
      for (const m of br.matchAll(/(?<![A-Z][a-z]{0,4}\.\s)\b[a-z]{3,}\b/g)) {
        bracketWords++;
        const w = m[0];
        if (known(w)) continue;
        for (const [from, to] of BRACKET_CONFUSIONS) {
          const i = w.indexOf(from);
          if (i < 0) continue;
          const c = w.slice(0, i) + to + w.slice(i + from.length);
          if (common2(c)) {
            record("bracketEnglishMisreadings", `${e.key}: ${w} -> ${c}`);
            bracketUnknown.set(w, (bracketUnknown.get(w) ?? 0) + 1);
            break;
          }
        }
      }

  // Word-level classes (outside brackets) --------------------------------
  for (const [pi, p] of e.p.entries()) {
    const text = wordText(p, pi);

    for (const m of text.matchAll(/\bthou shall\b/gi)) record("thouShall", `${e.key}: ${ctx(text, m.index, 10)}`);
    for (const m of text.matchAll(/[a-z]+-[a-z]+/g)) {
      const joined = m[0].replace(/-/g, "");
      if (!headwords.has(m[0]) && (known(joined) || [...joined].some((_, i) => [..."abcdefghijklmnopqrstuvwxyz"].some((ch) => known(joined.slice(0, i) + ch + joined.slice(i + 1))))))
        record("hyphenJunk", `${e.key}: ${ctx(text, m.index, m[0].length)}`);
    }

    // Glued punctuation and junk fragments.
    for (const m of text.matchAll(/[a-z]!\s+[a-z]/g)) record("gluedExclamation", `${e.key}: ${ctx(text, m.index, 3)}`);
    for (const m of text.matchAll(/\b[a-z]'\s+[a-z]/g)) record("strayApostrophe", `${e.key}: ${ctx(text, m.index, 3)}`);
    for (const m of text.matchAll(/[a-z]"\./g)) record("strayQuote", `${e.key}: ${ctx(text, m.index, 3)}`);
    for (const m of text.matchAll(/\S+/g)) {
      const tok = m[0];
      const core = tok.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
      if (/[/\\]/.test(tok) || tok.includes("->")) record("junkFragment", `${e.key}: ${ctx(text, m.index, tok.length)}`);
      else if (/^[a-z]*\d[a-z]+$/i.test(core) && !/^\d+(st|nd|rd|th|d)$/i.test(core)) record("junkFragment", `${e.key}: ${ctx(text, m.index, tok.length)}`);
      else if (/[A-Za-z][!^«£][A-Za-z]/.test(tok)) record("junkFragment", `${e.key}: ${ctx(text, m.index, tok.length)}`);
    }

    // Unknown words, split words, joined words, headword echoes.
    const toks = [...text.matchAll(/[A-Za-z]+(?:['-][A-Za-z]+)*/g)];
    toks.forEach((m, i) => {
      const raw = m[0];
      const w = raw.toLowerCase().replace(/'/g, "");
      if (/^[a-z]/.test(raw) && w.length >= 3 && !known(raw.toLowerCase()) && !known(w)) {
        const u = unknownWords.get(w) ?? { n: 0, key: e.key };
        u.n++;
        unknownWords.set(w, u);
        record("unknownWordTokens", null);
        const rw = readerWeight.get(e.key) ?? 0;
        if (rw) {
          record("unknownWordTokensInScriptureEntries", null);
          readerWeighted += rw;
        }
        if (SAMPLE) sampleBag.push(`${e.key}: ${raw} ${ctx(text, m.index, raw.length)}`);
        // Joined word: exactly one split into two common words.
        const splits = [];
        for (let s = 2; s < w.length - 1; s++) {
          const a = w.slice(0, s), b = w.slice(s);
          if (common2(a) && common2(b) && (a.length <= 4 || b.length <= 4)) splits.push(`${a} ${b}`);
        }
        if (splits.length === 1) {
          const j = joinedWords.get(w) ?? { n: 0, split: splits[0], key: e.key };
          j.n++;
          joinedWords.set(w, j);
          record("joinedWords", `${e.key}: ${w} -> ${splits[0]}`);
        }
      }
      // Headword echo: a real-looking word one look-alike letter from this entry's headword.
      if (/^[a-z]/.test(raw) && w !== e.key && w.length >= 4 && oneAlikeSub(w, e.key) && (scripture.get(w) ?? 0) <= 2 && !lemmaCandidates(w).includes(e.key)) {
        const id = `${w} (in ${e.key})`;
        echoCandidates.set(id, (echoCandidates.get(id) ?? 0) + 1);
        record("headwordEchoCandidates", `${e.key}: ${ctx(text, m.index, raw.length)}`);
      }
      // Split word: this token and the next join into a known word, parts not both common.
      const next = toks[i + 1];
      if (next && /^[a-z]/.test(raw)) {
        const between = text.slice(m.index + raw.length, next.index);
        const b = next[0].toLowerCase();
        if (between === " " && /^[a-z]/.test(next[0]) && /^[a-z]+$/.test(b)) {
          const a = w;
          const joined = a + b;
          if (joined.length >= 4 && known(joined) && !(common(a) && common(b)) && !known(a + "-" + b) && !((a === "a" || a === "i") && baseKnown(b))) {
            const id = `${a} ${b}`;
            const s = splitPairs.get(id) ?? { n: 0, joined, key: e.key };
            s.n++;
            splitPairs.set(id, s);
            record("splitWords", `${e.key}: ${a} ${b} -> ${joined}`);
          }
        }
      }
    });

    // Authority suspects: Shah/Shale in attribution position, lone capitalized paragraphs.
    const trimmed = p.trim();
    const lastTok = trimmed.match(/([A-Z][a-z]+)\.?$/);
    if (lastTok && ["Shah", "Shale"].includes(lastTok[1])) record("authoritySuspects", `${e.key}: ${ctx(trimmed, trimmed.length - lastTok[0].length, lastTok[0].length)}`);
    for (const m of text.matchAll(/\b(Shah|Shale)\b(?=\s+(?:Dryden|Milton|Pope|Locke|Bailey|Spenser|Boyle)\b)/g))
      record("authoritySuspects", `${e.key}: ${ctx(text, m.index, m[0].length)}`);
    if (/^[A-Z][a-z]+\.?$/.test(trimmed)) {
      const tok = trimmed.replace(/\.$/, "");
      if ((capFreq.get(tok) ?? 0) < 5 && !AUTHORITIES.has(tok.toLowerCase())) record("loneAttributionSuspects", `${e.key}: "${trimmed}"`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Report

const top = (map, fmt, n = 25) =>
  [...map.entries()].sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0])).slice(0, n).map(([k, v]) => fmt(k, v));

const report = {
  entries: entries.length,
  headwords: headwords.size,
  classes: Object.fromEntries([...classes.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
  unknownDistinct: unknownWords.size,
  topUnknown: top(unknownWords, (w, v) => `${w} x${v.n} (e.g. in ${v.key})`),
  topSplits: top(splitPairs, (k, v) => `${k} -> ${v.joined} x${v.n} (e.g. in ${v.key})`),
  topJoined: top(joinedWords, (k, v) => `${k} -> ${v.split} x${v.n} (e.g. in ${v.key})`),
  readerWeightedUnknown: readerWeighted,
  topBracket: [...bracketUnknown.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${k} x${n}`),
  topEchoes: [...echoCandidates.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 25).map(([k, n]) => `${k} x${n}`),
};

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`${report.entries.toLocaleString()} entries, ${report.headwords.toLocaleString()} headwords`);
  for (const [name, c] of Object.entries(report.classes)) {
    console.log(`\n${name}: ${c.count.toLocaleString()}`);
    for (const ex of c.examples) console.log(`  ${ex}`);
  }
  console.log(`\ndistinct one-off unknown words: ${report.unknownDistinct.toLocaleString()}`);
  console.log(`top unknown: ${report.topUnknown.join(" | ")}`);
  console.log(`top splits: ${report.topSplits.join(" | ")}`);
  console.log(`top joined: ${report.topJoined.join(" | ")}`);
  console.log(`top headword echoes: ${report.topEchoes.join(" | ")}`);
  console.log(`top bracket misreadings: ${report.topBracket.join(" | ")}`);
  console.log(`\nreader-weighted unknown words (unknown tokens x scripture uses opening the entry): ${report.readerWeightedUnknown.toLocaleString()}`);
  if (SAMPLE) {
    for (let i = sampleBag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [sampleBag[i], sampleBag[j]] = [sampleBag[j], sampleBag[i]];
    }
    console.log(`\nrandom unknown words:\n  ${sampleBag.slice(0, SAMPLE).join("\n  ")}`);
  }
}
