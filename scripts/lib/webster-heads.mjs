// Headwords the OCR damaged too much to be recognized ("€LU MAX, n." for CLIMAX, "SCON'TEST, n." with the
// column rule read as an S, "TROTH, n." for TRUTH after TRUSTY). Missed, the whole entry runs into the one
// before it. The dictionary is alphabetical, so a damaged headword can only be a word that belongs between
// its neighbors: few enough to choose from safely.

const POS = String.raw`(?:n|a|v|adv|ppr|pp|prep|conj|interj|pret|pron)\.`;
// The italic "n." as Tesseract and the Archive read it.
const POS_READ = String.raw`(?:${POS}|(?:x|xn|nx|nm|mn|vn|zn|nn|71|7l|7i|ji|Ji|»|m|n,)\.?)`;
const HEAD = new RegExp(String.raw`^(\S(?:[^\[\](),;:]{1,28}?\S)?)(?:\s*[,;.]\s*|\s+)(?=${POS_READ}(?:\s|$))`);

/** The start of `line` if it looks like a headword before a part of speech: mostly capitals, however damaged. */
export function damagedHead(line) {
  const junk = line.match(/^[^A-Za-z€\d]{1,3}(?=\S)/)?.[0] ?? "";
  const m = line.slice(junk.length).match(HEAD);
  if (!m) return null;
  // "ASP'EN or ASP": filed under the first form.
  const or = m[1].match(/^(.{2,}?)\s+or\s+([A-Z€].+)$/);
  const token = or ? or[1] : m[1];
  const caps = (token.match(/[A-Z€]/g) ?? []).length;
  const lower = (token.match(/[a-z]/g) ?? []).length;
  const words = token.split(/\s+/);
  if (caps < 2 || lower > caps / 2 || words.length > 4) return null;
  if (words.some((w) => /^[A-Z][a-z]{2,}/.test(w))) return null; // "Shak." and other authorities
  return { token, ...(or ? { also: or[2] } : {}), rest: line.slice(junk.length + m[0].length) };
}

// "-IC" with its barred C ("LOXODROM'Té", "ANTIPHLOGIS'TI¢€", "AGRON TEALLY").
const endings = (token) =>
  token
    .replace(/(?<=[A-Z])[>~)\\]\s*(?=[A-Z])/g, "'") // a stress mark: "HE> ART-FELT", "HE)ART-EASE"
    .replace(/6(?=E)/g, "G")
    .replace(/(?<=[AEIOU])€€(?=['"]?[A-Z])/g, "CC") // O€€A'SION
    .replace(/[¢€]+[Cé]?|C[¢€]+|6(?=$|[A-Z' ])/g, "C")
    .replace(/(['’ ])T[eéE](S?)$/, "$1IC$2")
    .replace(/(['’ ]I)é$/, "$1C")
    .replace(/(['’ ])EC$/, "$1IC")
    .replace(/(['’ ])TEAL/, "$1ICAL");

const letters = (s) => s.toLowerCase().replace(/[^a-z]/g, "");

/** The token's letters as they might have been printed. */
export function plainHead(token) {
  return letters(
    endings(token)
      .replace(/(?<=[A-Z'"])[l1|!](?=['"]?[A-Z])/g, "I")
      .replace(/VV|\\V/g, "W")
      .replace(/II(?=[A-Z'])/g, "H")
      .replace(/0/g, "O")
      .replace(/[1|!]/g, "I"),
  );
}

// Letters the OCR takes for one another in capitals.
const ALIKE = ["ceog", "oqdcu", "iltjfr", "hnmkab", "uvyn", "vwm", "prbf", "xzk", "sb", "ae"];
const alike = (a, b) => ALIKE.some((g) => g.includes(a) && g.includes(b));

// One capital read as two, or two as one: seen -> printed.
const SPLITS = [["h", "li"], ["m", "ni"], ["m", "in"], ["n", "ri"], ["n", "ii"], ["u", "li"], ["u", "ii"], ["d", "cl"], ["d", "ci"], ["k", "ic"], ["w", "vi"]];
const JOINS = [["ii", "h"], ["li", "h"], ["ti", "h"], ["tl", "h"], ["ll", "h"], ["ii", "u"], ["ii", "n"], ["rn", "m"], ["ni", "m"], ["in", "m"], ["vv", "w"], ["cl", "d"], ["ie", "k"], ["vu", "vi"], ["vi", "i"], ["ui", "i"], ["tl", "ti"]];

/** How far a damaged reading is from a word: look-alike letters count less, and so does a stray first letter. */
export function readingCost(seen, word) {
  let prev = [0], before = null;
  // The cut between columns can take a word's first letters ("EWITCH'MENT").
  for (let j = 1; j <= word.length; j++) prev[j] = prev[j - 1] + (j <= 3 ? 0.6 : 1);
  for (let i = 1; i <= seen.length; i++) {
    const row = [i === 1 ? 0.6 : prev[0] + 1];
    for (let j = 1; j <= word.length; j++) {
      const a = seen[i - 1], b = word[j - 1];
      row[j] = Math.min(prev[j - 1] + (a === b ? 0 : alike(a, b) ? 0.5 : 1), prev[j] + 1, row[j - 1] + 1);
      for (const [s, w] of SPLITS) if (a === s && j > 1 && word[j - 2] === w[0] && b === w[1]) row[j] = Math.min(row[j], prev[j - 2] + 0.5);
      if (before) for (const [s, w] of JOINS) if (a === s[1] && seen[i - 2] === s[0] && word.startsWith(w, j - w.length)) row[j] = Math.min(row[j], (w.length === 1 ? before[j - 1] : before[j - 2] ?? 9) + 0.5);
    }
    before = prev;
    prev = row;
  }
  return prev[word.length];
}

/** Sorted word list for `resolveHead`: Map of word -> how sure we are that it is a word (0 sure, more is less). */
export function makeLexicon(entries) {
  const words = [...entries].map(([w, doubt]) => ({ flat: w.replace(/-/g, ""), word: w, doubt })).filter((e) => e.flat.length > 1);
  words.sort((a, b) => (a.flat < b.flat ? -1 : a.flat > b.flat ? 1 : 0));
  return words;
}

function firstAtLeast(lexicon, flat) {
  let lo = 0, hi = lexicon.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lexicon[mid].flat < flat) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Inflections a dictionary lists after `key` ("colluded", "colluding"), for a neighbor's participles and adverb. */
const inflections = (key, pos) => {
  const stem = key.replace(/e$/, "");
  if (pos === "pp.") return [`${stem}ed`];
  if (pos === "ppr.") return [`${stem}ing`];
  if (pos === "adv.") return [`${key}ly`];
  return pos === "n." ? [`${key}ness`, `${stem}er`] : [];
};

/** What a part of speech says about a word's ending ("adv." is "-ly"): the cost of not having it. */
function endingCost(word, pos = "") {
  if (pos === "adv.") return word.endsWith("ly") ? 0 : 0.8;
  if (pos === "ppr.") return word.endsWith("ing") ? 0 : 1.2;
  if (pos === "pp.") return /(?:ed|t|n)$/.test(word) ? 0 : 0.8;
  if (pos === "n." && /[^i]ly$/.test(word) && word.length > 6) return 0.6; // TECHNICALITY is not "technically"
  return 0;
}

/**
 * The key of the word a damaged headword stands for, given the keys before and after it, or null: a word
 * of the lexicon that fits between them and could be misread so, or the token itself if it reads
 * cleanly and fits.
 */
export function resolveHead(token, before, after, lexicon, pos, most = 2.2) {
  const seen = plainHead(token);
  if (seen.length < 2) return null;
  const from = before.replace(/-/g, ""), to = after.replace(/-/g, "");
  if (from > to) return null;
  const limit = Math.min(most, 0.31 * seen.length);
  let best = null;
  const offer = (word, flat, cost) => {
    cost += endingCost(flat, pos);
    if (!best || cost < best.cost - 1e-9) best = { word, flat, cost, tie: false };
    else if (Math.abs(cost - best.cost) < 1e-9 && flat !== best.flat) best.tie = true;
  };
  const consider = (word, flat, doubt) => {
    if (Math.abs(flat.length - seen.length) > 3) return;
    const reading = readingCost(seen, flat);
    // A headword only one reading has may itself be misread: it must be a near match.
    if (reading <= (doubt >= 1 ? Math.min(1, limit) : limit)) offer(word, flat, reading + doubt);
  };
  for (let i = firstAtLeast(lexicon, from); i < lexicon.length && lexicon[i].flat <= to; i++) consider(lexicon[i].word, lexicon[i].flat, lexicon[i].doubt);
  for (const w of inflections(from, pos)) if (from <= w && w <= to) consider(w, w, 0.3);
  const clean = /^[A-Za-z€'’"\- ]+$/.test(endings(token)) && seen.length >= 4 && from <= seen && seen <= to;
  if (clean) {
    const word = endings(token).split("-").map(plainHead).filter(Boolean).join("-");
    offer(word, seen, 0.8 + 0.3 * (token.match(/[a-z]/g) ?? []).length);
  }
  return best && !best.tie ? best.word : null;
}

/** Is `word` one the lexicon is sure of? */
export function isSure(word, lexicon) {
  const flat = word.replace(/-/g, "");
  for (let i = firstAtLeast(lexicon, flat); i < lexicon.length && lexicon[i].flat === flat; i++) if (!lexicon[i].doubt) return true;
  return false;
}

/**
 * Among damaged headwords nothing else could place, the runs of two or more that are in order among
 * themselves ("PHAR'ISAISM", "PHARMACEU'TICS", "PHEN'GITE" stranded after PEWTERER): `items` are
 * { line, token, pos } in reading order; returns those of the runs with their keys.
 */
export function strandedRuns(items, farthest = 80) {
  const out = [];
  let run = [];
  const close = () => {
    if (run.length > 1) out.push(...run);
    run = [];
  };
  for (const it of items) {
    const key = plainHead(it.token);
    const clean = it.pos && key.length >= 4 && /^[A-Z€'’\- ]+$/.test(endings(it.token));
    if (!clean) continue;
    const last = run[run.length - 1];
    if (last && !(key[0] === last.key[0] && last.key <= key && it.line - last.line <= farthest)) close();
    run.push({ ...it, key });
  }
  close();
  return out;
}

/** How many headwords of a page's text stand in alphabetical order: columns cut or spliced wrongly lose some. */
export function orderedHeads(text) {
  const tails = [];
  for (const line of text.split(/\r?\n/)) {
    const head = damagedHead(line.trim());
    const key = head && plainHead(head.token);
    if (!key || key.length < 2) continue;
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] <= key) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = key;
  }
  return tails.length;
}

/**
 * Which of two readings of a page to use: the one with fewer unrecognized words, unless they are close
 * and the other keeps clearly more of the page's entries apart and in order. `bad` is the share of
 * unrecognized words.
 */
export function betterReading(a, b) {
  const [first, second] = a.bad <= b.bad ? [a, b] : [b, a];
  const worse = second.bad / Math.max(first.bad, 0.001), more = orderedHeads(second.text) - orderedHeads(first.text);
  return (worse <= 1.15 && more >= 2) || (worse <= 1.4 && more >= 5) ? second : first;
}

/**
 * How much a spelling looks like a word, from the letter triples of the words given: its rarest triple
 * decides ("invidtiousness" has "dti", "vivand" has "iva" but "viand" is the word the text uses).
 */
export function makeSpelling(words) {
  const seen = new Map();
  const triples = (w) => Array.from({ length: w.length }, (_, i) => `^${w}$`.slice(i, i + 3));
  for (const w of new Set(words)) for (const t of new Set(triples(w))) seen.set(t, (seen.get(t) ?? 0) + 1);
  return (key) => Math.min(...key.split("-").filter(Boolean).flatMap((w) => triples(w).map((t) => Math.log2((seen.get(t) ?? 0) + 0.5))));
}

/** "hydraulle", "athletle", "hydraulleal": the barred C of a printed "-IC", "-ICAL" as the Archive read it. */
export function barredEnding(key) {
  return key.replace(/(?:[lit]e|i[ec]e)$/, "ic").replace(/(?:[lit]e)al(ly)?$/, "ical$1");
}
