// OCR repair for the 1828 dictionary text. A word the vocabulary doesn't know is replaced by the
// most likely known word one OCR mistake away:
//   1. a classic misreading from the table below ("tlie" -> "the", "(jrovidential" -> "providential"),
//      for any word, when the fix is far more common than the misreading;
//   2. otherwise any single substituted, dropped or extra letter ("feaat" -> "feast"), only for
//      one-off words (seen at most twice) of 5+ letters: a word the OCR text repeats is real.
// A fix is made only when it clearly beats the alternatives, so ambiguous words are left alone.
// Capitalized words that recur (Webster's authorities: Locke, Bailey, Dryden; abbreviations: Deut.)
// are never touched; one-off capitalized words are fixed toward scripture names ("Hehrews" ->
// "Hebrews", "Kgypt" -> "Egypt") and other recurring capitalized words ("Knglish" -> "English").
// Brackets (etymologies, full of foreign words) are never touched.

const CONFUSIONS = [
  ["li", "h"], ["il", "h"], ["tl", "th"], ["U", "li"], ["fl", "ff"], ["fl", "ffi"], ["fi", "ffi"], ["rn", "m"], ["m", "rn"],
  ["im", "u"], ["iu", "in"], ["ii", "u"], ["ii", "n"], ["cl", "d"], ["d", "cl"], ["ri", "n"], ["in", "m"], ["ni", "m"],
  ["vv", "w"], ["cli", "ch"], ["(j", "p"], ["(i", "p"], ["1", "l"], ["0", "o"], ["^", "s"], ["«", "s"], ["£", "f"],
  ["c", "e"], ["e", "c"], ["l", "i"], ["i", "l"], ["f", "t"], ["t", "f"], ["h", "b"], ["b", "h"], ["u", "n"], ["n", "u"],
  ["v", "y"], ["K", "E"], ["q", "o"],
];
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

// Letters the OCR confuses with each other (similar shapes in the 1828 typeface). Junk characters
// (^ « £ 0 1) may stand for any letter.
const ALIKE = ["aeocsu", "iltfjr", "hbk", "nmu", "vyw", "gqy", "pq", "dl"];
const looksAlike = (a, b) => !/[a-z]/.test(a) || ALIKE.some((g) => g.includes(a) && g.includes(b));

/**
 * @param {object} o
 * @param {Set<string>} o.headwords   dictionary keys
 * @param {Map<string, number>} o.scripture  scripture word counts (lowercase)
 * @param {Set<string>} o.names       scripture words only ever capitalized (names)
 * @param {Map<string, number>} o.ocrFreq  lowercase word counts in the OCR text
 * @param {Map<string, number>} o.capFreq  counts of capitalized words in the OCR text, as written
 * @param {(w: string, o?: object) => string[]} o.lemmas  inflection -> candidate headwords
 */
export function makeRepairer({ headwords: allHeadwords, scripture, names, ocrFreq, capFreq, lemmas }) {
  const freq = (w) => ocrFreq.get(w) ?? 0;
  // Headwords the OCR damaged (UNIVEKSITY, EDIET) must not count as words, or good text gets
  // "corrected" toward them. A headword is trusted if scripture or the text uses it, or if no common
  // word is one look-alike letter away from it (DEFLECT is rare but real; UNIVEKSITY is next to "university").
  const confirmed = new Set([...allHeadwords].filter((k) => scripture.has(k) || freq(k) >= 2));
  const nearCommon = (k) => {
    for (let i = 0; i < k.length; i++)
      for (const ch of ALPHABET) {
        if (ch === k[i] || !looksAlike(k[i], ch)) continue;
        const c = k.slice(0, i) + ch + k.slice(i + 1);
        if ((confirmed.has(c) || scripture.has(c)) && freq(c) + 3 * (scripture.get(c) ?? 0) >= 10) return true;
      }
    return false;
  };
  const headwords = new Set([...allHeadwords].filter((k) => confirmed.has(k) || !nearCommon(k)));

  const knownMemo = new Map();
  /** A real word: a headword, a scripture word, or a regular inflection of a headword. */
  const known = (w) => {
    let k = knownMemo.get(w);
    if (k === undefined) {
      k = headwords.has(w) || scripture.has(w) || lemmas(w, { strict: true }).some((c) => headwords.has(c));
      knownMemo.set(w, k);
    }
    return k;
  };
  const score = (w) => freq(w) + 3 * (scripture.get(w) ?? 0) + (headwords.has(w) ? 5 : 0);
  const occurs = (c) => ocrFreq.has(c) || scripture.has(c) || headwords.has(c);

  /** The single best candidate, if it clearly beats the runner-up (3x as common). */
  const best = (found) => {
    const ranked = [...found].sort((a, b) => score(b) - score(a));
    if (!ranked.length || score(ranked[0]) === 0) return null;
    if (ranked.length > 1 && score(ranked[0]) < 3 * score(ranked[1])) return null;
    return ranked[0];
  };

  /** Classic misreadings: a fix from the table, far more common than the misreading itself. */
  function classic(tok, accept) {
    const found = new Set();
    for (const [from, to] of CONFUSIONS)
      for (let i = tok.indexOf(from); i >= 0; i = tok.indexOf(from, i + 1)) {
        const c = (tok.slice(0, i) + to + tok.slice(i + from.length)).toLowerCase();
        if (occurs(c) && accept(c)) found.add(c);
      }
    const b = best(found);
    const self = freq(tok.replace(/^\(/, "").toLowerCase());
    // Short words need a stronger case: "loot"/"loof", "park"/"pare" are both real.
    const ratio = tok.length <= 4 ? 10 : 3;
    return b && score(b) >= ratio * Math.max(self, 1) ? b : null;
  }

  /**
   * A one-letter slip the OCR plausibly made, for one-off words of 5+ letters: a letter swapped for
   * a similar-looking one, or a letter dropped or added inside the word. Changes at the ends are
   * left out, since those turn one real word into another (persevered/persevere, educed/reduced).
   */
  function edit(tok, accept) {
    const t = tok.replace(/^\(/, "").toLowerCase();
    if (t.length < 5 || freq(t) > 2 || !/^[a-z^«£01]+$/.test(t)) return null;
    const found = new Set();
    const tryAdd = (c) => occurs(c) && accept(c) && found.add(c);
    for (let i = 0; i < t.length; i++) {
      for (const ch of ALPHABET) if (ch !== t[i] && looksAlike(t[i], ch)) tryAdd(t.slice(0, i) + ch + t.slice(i + 1));
      if (i > 0 && i < t.length - 1) tryAdd(t.slice(0, i) + t.slice(i + 1));
    }
    if (t.length >= 6) for (let i = 1; i < t.length; i++) for (const ch of ALPHABET) tryAdd(t.slice(0, i) + ch + t.slice(i));
    const b = best(found);
    return b && score(b) >= 10 ? b : null;
  }

  // Words the OCR text repeats are real (technical terms, old spellings, words whose headword was
  // lost), unless they are a classic misreading ("tlie" appears thousands of times).
  const frequent = new Set();
  for (const [w, n] of ocrFreq) if (n >= 3 && !known(w) && !classic(w, known)) frequent.add(w);
  const isWord = (w) => known(w) || frequent.has(w);

  // Capitalized words worth fixing toward: scripture names and capitalized words the text repeats.
  const capTargets = new Set(names);
  for (const [w, n] of capFreq) if (n >= 20) capTargets.add(w.toLowerCase());
  const commonWord = (c) => isWord(c) && freq(c) >= 50; // sentence starts: "Tlie" -> "The"

  const cache = new Map();
  let fixes = 0;
  // SHOW_FIXES=1 prints a random sample of the changes, for checking the repair's accuracy.
  const changes = process.env.SHOW_FIXES ? [] : null;
  const seen = { tokens: 0, unknownBefore: 0, unknownAfter: 0 };

  function fixToken(tok) {
    if (cache.has(tok)) return cache.get(tok);
    let out = tok;
    const paren = tok.startsWith("(") ? "(" : "";
    const bare = tok.slice(paren.length);
    const lower = bare.toLowerCase();
    if (/^[A-Z]/.test(bare)) {
      const oneOff = (capFreq.get(bare) ?? 0) <= 1;
      const fragment = /[a-z][A-Z]|^[A-Z]{2,}/.test(bare); // "iMENT", "lCATE": broken headwords
      if (oneOff && !fragment && /[a-z]/.test(bare) && !names.has(lower) && !isWord(lower)) {
        const b = classic(bare, (c) => capTargets.has(c) || commonWord(c)) ?? edit(bare, (c) => capTargets.has(c));
        // "Ufe" is "life": a capital U standing for "li" stays lowercase.
        if (b) out = paren + (bare.startsWith("U") && b.startsWith("li") ? b : b[0].toUpperCase() + b.slice(1));
      }
    } else if (!isWord(lower) && !(paren && isWord(lower))) {
      const b = classic(tok, isWord) ?? edit(tok, isWord);
      if (b) out = b;
    }
    cache.set(tok, out);
    return out;
  }

  /** Repair a paragraph. Bracketed text is left as is. */
  function repair(text) {
    return text.replace(/\[[^\]]*\]|\(?[A-Za-z^«£01]*[A-Za-z][A-Za-z^«£01]*/g, (tok) => {
      if (tok.startsWith("[") || tok.replace(/^\(/, "").length < 3) return tok;
      const isLower = /^[a-z]/.test(tok);
      if (isLower) {
        seen.tokens++;
        if (!isWord(tok.toLowerCase())) seen.unknownBefore++;
      }
      const fixed = fixToken(tok);
      if (fixed !== tok) {
        fixes++;
        if (changes && Math.random() < 0.004) changes.push(`${tok} -> ${fixed}`);
      }
      if (isLower && !isWord(fixed.replace(/^\(/, "").toLowerCase())) seen.unknownAfter++;
      return fixed;
    });
  }

  return { repair, fixes: () => fixes, stats: () => seen, isWord, sample: () => changes ?? [] };
}
