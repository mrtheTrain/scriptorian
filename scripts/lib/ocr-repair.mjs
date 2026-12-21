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
  ["li", "h"], ["il", "h"], ["h", "li"], ["tl", "th"], ["U", "li"], ["fl", "ff"], ["fl", "ffi"], ["fi", "ffi"], ["ff", "w"], ["rn", "m"], ["m", "rn"],
  ["im", "u"], ["iu", "in"], ["ii", "u"], ["ii", "n"], ["cl", "d"], ["d", "cl"], ["ri", "n"], ["in", "m"], ["ni", "m"], ["ji", "p"], ["7n", "m"], ["7m", "m"], ["7l", "n"], ["7i", "n"], ["iun", "um"],
  ["vv", "w"], ["cli", "ch"], ["(j", "p"], ["(i", "p"], ["1", "l"], ["0", "o"], ["^", "s"], ["«", "s"], ["£", "f"],
  ["c", "e"], ["e", "c"], ["l", "i"], ["i", "l"], ["f", "t"], ["t", "f"], ["h", "b"], ["b", "h"], ["u", "n"], ["n", "u"],
  ["v", "y"], ["K", "E"], ["q", "o"],
];
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

// Misreadings multi() may combine within one word, token side first: "ii" for "u"/"n", "iii"
// for "m", "jj"/"ji" for "p" or "g", "li" for "h", "il"/"cl" for "d", "iv" for "w"…
const MULTI_CONFUSIONS = [
  ["ii", "u"], ["ii", "n"], ["ii", "h"], ["iii", "m"], ["iii", "ui"], ["iii", "in"], ["ni", "m"], ["in", "m"], ["rn", "m"], ["ri", "n"], ["rii", "m"],
  ["li", "h"], ["il", "h"], ["h", "li"], ["li", "b"], ["h", "b"], ["il", "d"], ["cl", "d"], ["ji", "p"], ["jj", "p"], ["jj", "g"], ["ij", "g"],
  ["ti", "u"], ["tl", "th"], ["fl", "ff"],["vv", "w"], ["iv", "w"], ["m", "rn"], ["m", "in"], ["u", "ii"], ["n", "ii"],
  ["ui", "m"], ["iu", "m"], ["ri", "u"], ["im", "un"], ["tli", "th"], ["tl", "d"], ["m", "ni"], ["ii", "m"], ["ij", "y"], ["j", "y"], ["^", "s"], ["«", "s"], ["£", "f"], ["!", "l"], ["!", "i"], ["|", "l"], ["|", "i"],
];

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

  // Tails of known words ("tence" in "sentence", "iness" in "happiness"): tokens
  // like these are hyphenation fragments, and their own frequency is real evidence.
  const suffixFragments = new Set();
  for (const w of [...headwords, ...scripture.keys()])
    for (let i = 1; i + 4 <= w.length; i++) suffixFragments.add(w.slice(i));

  /** The single best candidate, if it clearly beats the runner-up (3x as common). */
  const best = (found) => {
    const ranked = [...found].sort((a, b) => score(b) - score(a));
    if (!ranked.length || score(ranked[0]) === 0) return null;
    if (ranked.length > 1 && score(ranked[0]) < 3 * score(ranked[1])) return null;
    return ranked[0];
  };

  /** Classic misreadings: a fix from the table, far more common than the misreading itself. */
  function classic(tok, accept, selfFreq = null) {
    const found = new Set();
    for (const [from, to] of CONFUSIONS)
      for (let i = tok.indexOf(from); i >= 0; i = tok.indexOf(from, i + 1)) {
        // "ff" for "w" is a word-initial misreading (ffiseman, ffalton); medial
        // "ff" is real (affections, doff) and must not become "w".
        if (from === "ff" && i !== 0) continue;
        // A token containing "7" is repaired only by a 7-confusion (7nake, 7massy,
        // 7less): any other candidate still carries the 7 and is garble-to-garble.
        if (tok.includes("7") && !from.startsWith("7")) continue;
        const c = (tok.slice(0, i) + to + tok.slice(i + from.length)).toLowerCase();
        if (occurs(c) && accept(c)) found.add(c);
      }
    const b = best(found);
    const bare = tok.replace(/^\(/, "").toLowerCase();
    // A misreading the OCR repeats ("diflerent", "eflect") must not shield itself
    // with its own frequency: cap the self term for longer tokens. But a recurring
    // real word or fragment ("cartilage", "iness", "tained", "tence") is also
    // frequent, so the capped path additionally requires a strictly known,
    // overwhelmingly common candidate and never applies to a token that is the
    // tail of a known word (a hyphenation fragment, not a misreading).
    const capped = bare.length >= 5 && freq(bare) > 4 && !suffixFragments.has(bare);
    // Short words need a stronger case: "loot"/"loof", "park"/"pare" are both real.
    // A caller may judge the token by its capitalized frequency instead (selfFreq):
    // "Tlie" recurs as a misreading, so its lowercase frequency must not shield it.
    const ratio = selfFreq !== null || tok.length <= 4 ? 10 : 3;
    // The cap only ever adds fixes: a candidate that already beats the token's full
    // frequency keeps winning exactly as before ("oflender" -> "offender").
    const uncappedOk = score(b) >= ratio * Math.max(selfFreq ?? freq(bare), 1);
    const cappedOk = capped && score(b) >= ratio * 4 && known(b) && score(b) >= 100;
    return b && (uncappedOk || cappedOk) ? b : null;
  }

  /**
   * A one-letter slip the OCR plausibly made, for one-off words of 5+ letters: a letter swapped for
   * a similar-looking one, or a letter dropped or added inside the word. Changes at the ends are
   * left out, since those turn one real word into another (persevered/persevere, educed/reduced).
   */
  function edit(tok, accept) {
    const t = tok.replace(/^\(/, "").toLowerCase();
    if (t.length < 5 || freq(t) > 2 || !/^[a-z^«£01]+$/.test(t)) return null; // "7" tokens: classic 7-confusions only
    const subs = new Set();
    const dels = new Set();
    const trySub = (c) => occurs(c) && accept(c) && subs.add(c);
    const tryDel = (c) => occurs(c) && accept(c) && dels.add(c);
    for (let i = 0; i < t.length; i++) {
      for (const ch of ALPHABET) if (ch !== t[i] && looksAlike(t[i], ch)) trySub(t.slice(0, i) + ch + t.slice(i + 1));
      if (i > 0 && i < t.length - 1) tryDel(t.slice(0, i) + t.slice(i + 1));
    }
    const bSub = best(subs);
    // A substitution fix wins outright (also at headword score >=5: "brech" -> "broch",
    // not the insertion "breach"), so insertions cannot dilute its margin
    // ("laven" -> "raven", not blocked by "leaven").
    if (bSub && (score(bSub) >= 10 || (headwords.has(bSub) && score(bSub) >= 5))) return bSub;
    // A token that splits cleanly into two words ("acton" -> "act on") is two
    // words, not one word missing a letter ("action").
    let splits = 0;
    for (let s = 2; s <= t.length - 2; s++) {
      const a = t.slice(0, s), c = t.slice(s);
      if (common2(a) && common2(c) && known(a) && known(c) && (FUNCTION_WORDS.has(a) || FUNCTION_WORDS.has(c))) splits++;
    }
    if (splits === 1) return null;
    const ins = new Set();
    const tryIns = (c) => occurs(c) && accept(c) && ins.add(c);
    for (let i = 1; i < t.length; i++) for (const ch of ALPHABET) tryIns(t.slice(0, i) + ch + t.slice(i));
    const bi = best(ins);
    const bDel = best(dels);
    // A deletion fix yields to a dominant insertion ("brough" -> "brought", not "bough").
    if (bDel && score(bDel) >= 10) {
      if (bi && known(bi) && score(bi) >= 3 * score(bDel)) return bi;
      return bDel;
    }
    return bi && known(bi) && score(bi) >= 10 ? bi : null;
  }

  /**
   * Strong dropped-letter fix for short or repeated words edit() cannot reach
   * ("heavn" -> "heaven", "evn" -> "even", "powr" -> "power"): insertions only —
   * substitutions/deletions at this length turn garbles into unrelated real words
   * ("tmie" -> "tie", "smn" -> "sun", "holp" -> "help" for the archaic past tense
   * Webster is discussing). The winner must be a strictly known word scoring >=50
   * and beating the runner-up 5x.
   */
  function editStrong(tok, accept) {
    const t = tok.replace(/^\(/, "").toLowerCase();
    if (t.length < 3 || !/^[a-z]+$/.test(t)) return null;
    if (freq(t) > (t.length >= 5 ? 15 : 10)) return null;
    const found = new Set();
    const tryAdd = (c) => occurs(c) && accept(c) && known(c) && found.add(c);
    for (let i = 1; i < t.length; i++) for (const ch of ALPHABET) tryAdd(t.slice(0, i) + ch + t.slice(i));
    let b = null;
    for (const c of found) if (!b || score(c) > score(b)) b = c;
    if (!b || score(b) < (t.length >= 5 ? 50 : 200)) return null;
    // The winner must dominate every one-step neighbour, not just other insertions:
    // a substitution neighbour ("orer" -> "over", "acis" -> "acts", "seah" -> "seal")
    // is at least as plausible an OCR slip as the dropped letter.
    const neighbours = new Set(found);
    for (let i = 0; i < t.length; i++) {
      for (const ch of ALPHABET) if (ch !== t[i]) {
        const c = t.slice(0, i) + ch + t.slice(i + 1);
        if (occurs(c) && known(c)) neighbours.add(c);
      }
      if (i > 0 && i < t.length - 1) {
        const c = t.slice(0, i) + t.slice(i + 1);
        if (occurs(c) && known(c)) neighbours.add(c);
      }
    }
    for (const c of neighbours) if (c !== b && score(b) < 5 * Math.max(score(c), 1)) return null;
    return b;
  }

  /**
   * Several look-alike misreadings in one word ("appoiiiteil" -> "appointed", "jirotectcd" ->
   * "protected", "prejjaration" -> "preparation"), which the one-step repairs above cannot reach.
   * A weighted edit distance: an OCR confusion from MULTI_CONFUSIONS costs 0.5, a look-alike letter
   * (never the first) 0.6, a stray junk mark 0.3; no other change is allowed. The best word must be
   * close for its length, attested, and clearly beat every other word (by 0.5, or 3x as common
   * when closer than 1). Only for rare tokens of 5+ letters that look damaged, with no clean
   * two-word split.
   */
  function multi(tok, accept) {
    const t = tok.replace(/^\(/, "").toLowerCase();
    // A recurring token is usually a real word; a recurring misreading ("sivell", "disoriler")
    // is fixed below only by a single confusion into a far more common word.
    if (t.length < 5 || freq(t) > 10 || !/^[a-z^«£!'|]+$/.test(t) || !/[a-z]{2}/.test(t)) return null;
    // "kViseman", "iOUghl": a capital second letter means the start is too damaged to place;
    // an inner "U" or "H" stands for "ll"/"li" ("compeUing" is "compelling"), which the
    // lowercase comparison would misread.
    if (/^\(?[a-z][A-Z]/.test(tok) || /[a-z][UH]/.test(tok)) return null;
    const bare = t.replace(/[^a-z]/g, "");
    const cands = multiCandidates(t);
    // Only a token that looks damaged: a letter triple real words (almost) never have ("iio",
    // "bne", "cme"). Rare real words ("fuliginous", "skillet", "misgave") have none.
    // An undamaged-looking token may still be fixed by one table confusion into a common word
    // ("sivell" -> "swell", "convemences" -> "conveniences"), checked after scoring.
    const looksDamaged = bare !== t || triples(bare).some((g) => (multiVocab.triples.get(g) ?? 0) <= 2);
    // Only look-alikes and table confusions, no plain slips ("ratik" is not "ratio",
    // "hypercritical" not "hypocritical"); a short word gets one, a longer word more.
    const limit = bare.length <= 6 ? 0.5 : bare.length <= 8 ? 1 : 2;
    let best = null, bestCost = Infinity, second = null, secondCost = Infinity;
    for (const c of cands) {
      if (!accept(c)) continue;
      const cost = ocrCost(t, c, limit + 1, true);
      if (cost < bestCost || (cost === bestCost && score(c) > score(best))) {
        second = best; secondCost = bestCost;
        best = c; bestCost = cost;
      } else if (cost < secondCost || (cost === secondCost && score(c) > score(second))) {
        second = c; secondCost = cost;
      }
    }
    // The word must be attested (scripture, or the text itself), not a damaged headword.
    multiInfo = `${bestCost.toFixed(1)} vs ${second}:${secondCost.toFixed(1)}`;
    if (!best || bestCost > limit || score(best) < 10 || !(scripture.has(best) || freq(best) >= 3)) return null;
    // At most about one misread letter in seven of the word ("suliiiient" is not "sediment").
    if (bestCost > 0.5 && bestCost > 0.15 * best.length) return null;
    if (freq(t) > 2 && (bestCost > 0.5 || score(best) < 20 * freq(t))) return null;
    if (!looksDamaged && (bestCost > 0.5 || score(best) < 50 || bare.length < 6)) return null;
    // Not a piece of a word ("ousness", "impu") or a short abbreviation ("tim").
    if (best.length < 4 || (suffixFragments.has(best) && !scripture.has(best) && !allHeadwords.has(best))) return null;
    // The runner-up must be a full point further away: a near tie is a guess.
    if (second && (secondCost - bestCost < 0.5 || (secondCost - bestCost < 1 && score(best) < 3 * score(second)))) return null;
    // Two words run together are two words ("intolong" -> "into long"), not one garble.
    for (let s = 2; s <= bare.length - 2; s++) {
      const a = bare.slice(0, s), b = bare.slice(s);
      if (common2(a) && common2(b) && (FUNCTION_PARTS.has(a) || FUNCTION_PARTS.has(b))) return null;
    }
    return best;
  }

  // Vocabulary for multi(): strictly known words with some weight, indexed by letter pairs.
  let multiVocab = null;
  let multiInfo = "";
  const pairs = (w) => {
    const s = `^${w}$`;
    const out = new Set();
    for (let i = 0; i + 1 < s.length; i++) out.add(s.slice(i, i + 2));
    return out;
  };
  const triples = (w) => {
    const s = `^${w}$`;
    const out = [];
    for (let i = 0; i + 2 < s.length; i++) out.push(s.slice(i, i + 3));
    return out;
  };
  function multiCandidates(t) {
    if (!multiVocab) {
      multiVocab = { words: [], index: new Map(), triples: new Map() };
      // Letter triples of every real word (headwords too, however rare), for the damage test.
      for (const w of new Set([...allHeadwords, ...scripture.keys()]))
        if (/^[a-z]+$/.test(w) && (scripture.has(w) || confirmed.has(w))) for (const g of new Set(triples(w))) multiVocab.triples.set(g, (multiVocab.triples.get(g) ?? 0) + 1);
      const all = new Set([...headwords, ...scripture.keys(), ...ocrFreq.keys()]);
      for (const w of all) {
        if (w.length < 3 || !/^[a-z]+$/.test(w) || !known(w) || score(w) < 5) continue;
        const id = multiVocab.words.push(w) - 1;
        for (const p of pairs(w)) {
          if (!multiVocab.index.has(p)) multiVocab.index.set(p, []);
          multiVocab.index.get(p).push(id);
        }
      }
    }
    const bare = t.replace(/[^a-z]/g, "");
    const hits = new Map();
    for (const p of pairs(bare)) for (const id of multiVocab.index.get(p) ?? []) hits.set(id, (hits.get(id) ?? 0) + 1);
    const need = Math.max(2, Math.floor((bare.length + 1) * 0.35));
    const own = pairs(bare).size;
    // Ranked by shared letter pairs relative to both lengths (Jaccard), so a short common word
    // ("small" for "siiiall") is not crowded out by long words sharing a few pairs.
    return [...hits]
      .filter(([id, n]) => {
        const w = multiVocab.words[id];
        return n >= need && w.length >= bare.length - 4 && w.length <= bare.length + 2;
      })
      .map(([id, n]) => [id, n / (own + multiVocab.words[id].length + 1 - n)])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 300)
      .map(([id]) => multiVocab.words[id]);
  }

  /** Weighted OCR distance from token `t` to word `w` (see multi()); Infinity past `cap` or 2+ hard edits. */
  function ocrCost(t, w, cap = Infinity, noHard = false) {
    const n = t.length, m = w.length;
    // dp[i][j] = [cost, hard edits]; kept as two flat arrays.
    const cost = new Float64Array((n + 1) * (m + 1)).fill(Infinity);
    const hard = new Uint8Array((n + 1) * (m + 1));
    const at = (i, j) => i * (m + 1) + j;
    cost[0] = 0;
    // Best cost reached so far in each row: a confusion like "iii" -> "m" jumps rows, so the
    // search may stop only when no row ahead holds a path under the cap either.
    const rowBest = new Float64Array(n + 1).fill(Infinity);
    rowBest[0] = 0;
    const relax = (i, j, ni, nj, c, h) => {
      const from = at(i, j), to = at(ni, nj);
      const hh = hard[from] + h;
      if (hh > (noHard ? 0 : 1)) return;
      const v = cost[from] + c;
      if (v < cost[to] || (v === cost[to] && hh < hard[to])) {
        cost[to] = v;
        hard[to] = hh;
        if (v < rowBest[ni]) rowBest[ni] = v;
      }
    };
    // The table confusions that start at each position of the token.
    const startsAt = Array.from({ length: n + 1 }, (_, i) => MULTI_CONFUSIONS.filter(([from]) => t.startsWith(from, i)));
    for (let i = 0; i <= n; i++) {
      let ahead = Infinity;
      for (let k = i; k <= Math.min(n, i + 3); k++) ahead = Math.min(ahead, rowBest[k]);
      if (ahead > cap) return Infinity;
      for (let j = 0; j <= m; j++) {
        const here = cost[at(i, j)];
        if (here === Infinity) continue;
        if (i < n && j < m) {
          if (t[i] === w[j]) relax(i, j, i + 1, j + 1, 0, 0);
          // The first letter changes only by a table confusion ("iv" -> "w", "h" -> "li"): a
          // look-alike swap there makes another word ("tveaned" is "weaned", not "leaned").
          else if (i > 0 && /[a-z]/.test(t[i]) && looksAlike(t[i], w[j])) relax(i, j, i + 1, j + 1, 0.6, 0);
          else if (i > 0) relax(i, j, i + 1, j + 1, 1, 1);
        }
        if (i < n && (i > 0 || !/[a-z]/.test(t[i]))) relax(i, j, i + 1, j, /[a-z]/.test(t[i]) ? 1 : 0.3, /[a-z]/.test(t[i]) ? 1 : 0); // extra mark in the token
        if (j < m && j > 0) relax(i, j, i, j + 1, 1, 1); // letter the OCR dropped (not the first)
        for (const [from, to] of startsAt[i]) if (w.startsWith(to, j)) relax(i, j, i + from.length, j + to.length, 0.5, 0);
      }
    }
    // A repair that needs a plain slip must otherwise be close ("crawfish" is not "clownish").
    if (hard[at(n, m)] && cost[at(n, m)] > 1.5) return Infinity;
    return cost[at(n, m)];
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
  // Citation abbreviations and Shakespeare-attribution garbles are not common words:
  // "Dict." must not become "Diet", and "Shali" is stage-15's "Shak.", not "Shall".
  const CAP_PROTECT = new Set(["dict", "dicl", "shah", "shale", "shali", "shok"]);

  const cache = new Map();
  let fixes = 0;
  // SHOW_FIXES=1 prints a random sample of the changes, for checking the repair's accuracy.
  const changes = process.env.SHOW_FIXES ? [] : null;
  const seen = { tokens: 0, unknownBefore: 0, unknownAfter: 0 };
  const noteFix = (from, to) => {
    fixes++;
    if (changes && Math.random() < 0.004) changes.push(`${from} -> ${to}`);
  };

  const common = (w) => isWord(w) && freq(w) >= 20;
  const common2 = (w) => isWord(w) && ((scripture.get(w) ?? 0) >= 20 || freq(w) >= 100);

  // Structure passes (outside brackets only). Each is gated by the same precision rules as
  // the word-level repair: a change is made only when the result is a known word and the
  // original is not plausibly real text.

  // A split word's fragment is rarely a function word; a function-word part means the pair
  // is running text ("for ager", "transgress or", "to wage"), not a split word.
  const FUNCTION_PARTS = new Set([
    "of", "the", "all", "thy", "any", "off", "after", "to", "in", "on", "by", "for", "and",
    "a", "an", "or", "with", "as", "at", "from", "into", "upon", "over", "under", "before",
    "between", "through", "against", "without", "within", "about", "is", "are", "was", "were",
    "be", "been", "it", "its", "this", "that", "these", "those", "he", "she", "they", "we",
    "you", "his", "her", "their", "our", "your", "my", "not", "no", "nor", "but", "if", "than",
    "then", "so", "such", "each", "every", "other", "more", "most", "much", "many", "one", "two",
    "who", "whom", "what", "which", "when", "where", "why", "how", "less", "away", "up", "down",
    "out", "back", "forth", "home",
  ]);

  /** Join words split by a stray space ("con nection" -> "connection", "Jeho vah" -> "Jehovah"). */
  function joinSplits(seg) {
    const toks = [...seg.matchAll(/[A-Za-z]+(?:['-][A-Za-z]+)*/g)];
    if (toks.length < 2) return seg;
    let out = "";
    let last = 0;
    for (let i = 0; i < toks.length; i++) {
      const a = toks[i];
      const b = toks[i + 1];
      out += seg.slice(last, a.index);
      let joined = null;
      if (b && seg.slice(a.index + a[0].length, b.index) === " ") {
        if (a[0].includes("-") && /^[a-z]+$/.test(b[0])) {
          // A hyphen fragment running into the next word ("law-i ful" -> "lawful").
          // When the next token is a real running-text word ("g-uilt by", "w-ord is"),
          // only a directly known joined form may join — an edit-step candidate there
          // invents words ("guilty", "words") out of ordinary prose.
          const aJoined = a[0].replace(/-/g, "");
          const j0 = aJoined + b[0];
          // Two real words side by side ("ac-t or", "a-ny thing") are running text,
          // not fragments of one word — never join them, even into a headword.
          if (known(aJoined) && known(b[0])) joined = null;
          else if (known(j0) && (headwords.has(j0) || scripture.has(j0) || score(j0) >= 50)) joined = j0;
          else if (!FUNCTION_PARTS.has(b[0]) && !common(b[0])) joined = hyphenCandidate(j0, 10, 3);
        } else if (/^[a-z]+$/.test(a[0]) && /^[a-z]+$/.test(b[0])) {
          const j = a[0] + b[0];
          const singleOk = !(a[0].length === 1 && (a[0] === "a" || a[0] === "i") && isWord(b[0]));
          const functionPart = FUNCTION_PARTS.has(a[0]) || FUNCTION_PARTS.has(b[0]);
          const shortFragment = a[0].length <= 2 && known(b[0]) && freq(b[0]) >= 20;
          // Two common known words side by side are running text ("maid servant", "round head").
          // A Latin or technical piece ("juris diction") is not running English: each word must
          // be a scripture word or very common in the text.
          const everyday = (w) => scripture.has(w) || freq(w) >= 100;
          const bothKnown = known(a[0]) && known(b[0]) && freq(a[0]) >= 20 && freq(b[0]) >= 20;
          // ...and when both pieces are words, only a joined form that is a word in its own right
          // (a headword or scripture word) joins them, not an inflection ("use ding" -> "useding").
          const bothCommonKnown = bothKnown && ((everyday(a[0]) && everyday(b[0])) || !(allHeadwords.has(a[0] + b[0]) || scripture.has(a[0] + b[0])));
          // "told ed" is not "tolded": no suffix join onto an already-inflected form.
          const doubleInflection = b[0] === "ed" && lemmas(a[0]).some((c) => c !== a[0] && headwords.has(c));
          // The joined form must be strictly known (a headword/scripture word, or a scored
          // inflection), not merely a recurring misreading like "ofthe" or "liean". An
          // inflection counts by its lemma's score ("enterprises" by "enterprise").
          const joinedKnown =
            known(j) &&
            (headwords.has(j) || scripture.has(j) || score(j) >= 10 || lemmas(j, { strict: true }).some((c) => headwords.has(c) && score(c) >= 10));
          if (j.length >= 4 && singleOk && !functionPart && !shortFragment && !bothCommonKnown && !doubleInflection && joinedKnown) joined = j;
        } else if (/^[A-Z][a-z]+$/.test(a[0]) && /^[a-z]+$/.test(b[0])) {
          const j = (a[0] + b[0]).toLowerCase();
          if ((names.has(j) || capTargets.has(j) || (known(j) && freq(j) >= 20)) && !common(b[0])) joined = j[0].toUpperCase() + j.slice(1);
        }
      }
      if (joined) {
        noteFix(`${a[0]} ${b[0]}`, joined);
        out += joined;
        last = b.index + b[0].length;
        i++;
      } else {
        out += a[0];
        last = a.index + a[0].length;
      }
    }
    return out + seg.slice(last);
  }

  /**
   * One classic/edit step from a joined hyphen form ("fiom" -> "from",
   * "gianted" -> "granted", "uing" -> "using"). A one-step neighbour of a garble
   * is weak evidence, so the winner must beat the runner-up by `margin` and be a
   * strictly known, solidly scored word — not just any real word ("ding", "tion",
   * "lion" for "from"). The split-join caller passes looser limits: two fragments
   * agreeing on one word is stronger evidence than a lone hyphen token.
   */
  function hyphenCandidate(joined, minScore = 100, margin = 5) {
    const found = new Set();
    const tryAdd = (c) => {
      if (c && c !== joined && occurs(c) && isWord(c)) found.add(c);
    };
    for (const [from, to] of CONFUSIONS)
      for (let i = joined.indexOf(from); i >= 0; i = joined.indexOf(from, i + 1)) {
        if (from === "ff" && i !== 0) continue; // word-initial only, as in classic()
        tryAdd((joined.slice(0, i) + to + joined.slice(i + from.length)).toLowerCase());
      }
    if (joined.length >= 4) {
      for (let i = 0; i < joined.length; i++) {
        for (const ch of ALPHABET) if (ch !== joined[i] && looksAlike(joined[i], ch)) tryAdd(joined.slice(0, i) + ch + joined.slice(i + 1));
        if (i > 0 && i < joined.length - 1) tryAdd(joined.slice(0, i) + joined.slice(i + 1));
      }
      for (let i = 1; i < joined.length; i++) for (const ch of ALPHABET) tryAdd(joined.slice(0, i) + ch + joined.slice(i));
    }
    let b = null;
    let runnerUp = 0;
    for (const c of found) {
      const s = score(c);
      if (!b || s > score(b)) {
        runnerUp = b ? score(b) : runnerUp;
        b = c;
      } else if (s > runnerUp) runnerUp = s;
    }
    if (!b || !known(b) || score(b) < minScore || score(b) < margin * Math.max(runnerUp, 1)) return null;
    // A garble two edits from a function word probably is that function word, not a
    // content-word neighbour ("liom" -> "lion" for "from", "comse" -> "come" for
    // "course"): leave the typo visible rather than guess the content word.
    if (!FUNCTION_WORDS_GUARD.has(b)) {
      for (const fw of FUNCTION_WORDS_GUARD) if (editDistance(joined, fw) <= 2) return null;
    }
    return b;
  }

  const FUNCTION_WORDS_GUARD = new Set(
    "from of the all thy any off after to in on by for and with as at or an is are was were be it its this that he she they we you his her their our your my not no nor but if than then so such each every other more most much many one two who what which when where why how some".split(" ")
  );

  function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }

  /** Hyphen junk: "fi-om" -> "from", "ordinal-y" -> "ordinary" (real compounds stay). */
  function hyphenJunk(seg) {
    return seg.replace(/[a-z]+(?:-[a-z]+)+/g, (tok, offset, str) => {
      if (str[offset - 1] === "'") return tok; // "monk's-hood": possessive compound, not junk
      if (headwords.has(tok) || scripture.has(tok)) return tok;
      const parts = tok.split("-");
      // A compound of known words ("ferry-boat", "eye-lids") is Webster's hyphenation, not junk.
      if (parts.every((p) => known(p) && p.length >= 2)) return tok;
      const joined = tok.replace(/-/g, "");
      // A joined form that is itself a headword/scripture word is the word ("uni-son"
      // -> "unison", not "union"); otherwise prefer a classic/edit step from it
      // ("gi-anted" -> "granted", not "gianted"). Garbles with no good candidate
      // stay visible typos ("can-led", "ciu-e").
      const b =
        headwords.has(joined) || scripture.has(joined)
          ? joined
          : (joined.length >= 4 ? hyphenCandidate(joined) : null) ??
            (known(joined) && score(joined) >= 50 ? joined : null);
      if (!b) return tok;
      noteFix(tok, b);
      return b;
    });
  }

  /** Punctuation glued to words: "some! qualities", "a' friend", "afl'ection", "dukes] and". */
  function gluedPunct(seg) {
    let s = seg;
    s = s.replace(/[a-z]+'[a-z]+/g, (tok, offset, whole) => {
      if (/'(s|t|re|ve|ll|d|m)$/.test(tok) || tok === "o'clock") return tok;
      const bare = tok.replace(/'/g, "");
      // Inside a capitalized word ("Sha'k", "Du'ight") only drop the mark; never respell it.
      if (offset > 0 && /[A-Za-z]/.test(whole[offset - 1])) {
        if (!isWord(bare)) return tok;
        noteFix(tok, bare);
        return bare;
      }
      // "difl'erent", "afl'ection": the mark sits in a misreading. One classic fix into a common
      // word is safe; a pronunciation respelling ("rav'l", "uncup'pled") has none.
      const authority = /^ff[a-z]{3,}$/.test(bare) && (capFreq.get("W" + bare.slice(2)) ?? 0) >= 20 ? "W" + bare.slice(2) : null;
      const fixed = isWord(bare) ? bare : authority ?? (() => {
        const c = classic(bare, isWord);
        return c && bare.length >= 5 && score(c) >= 100 ? c : null;
      })();
      if (!fixed) return tok;
      noteFix(tok, fixed);
      return fixed;
    });
    s = s.replace(/([a-z]{2,})'(?=[,;:])/g, (m, w) => {
      if (w.endsWith("s") || !isWord(w)) return m;
      noteFix(m, w);
      return w;
    });
    s = s.replace(/\b([ai])'\s+(?=[a-z])/g, (m, w) => {
      noteFix(m.trim(), w);
      return w + " ";
    });
    s = s.replace(/([a-z]+)!\s+(?=[a-z])/g, (m, w) => {
      if (!isWord(w)) return m;
      noteFix(m.trim(), w);
      return w + " ";
    });
    s = s.replace(/([a-z]+)"\./g, (m, w) => {
      if (!isWord(w)) return m;
      noteFix(m, w + ".");
      return w + ".";
    });
    s = s.replace(/([a-z]+)\](?=[\s.,;:!?]|$)/g, (m, w) => {
      if (!isWord(w)) return m;
      noteFix(m, w);
      return w;
    });
    return s;
  }

  const FUNCTION_WORDS = new Set(["of", "the", "all", "thy", "any", "off", "after", "to", "in", "on", "by", "for", "and"]);
  const PREFIX_PARTS = new Set(["over", "under", "after", "fore", "out", "up", "down", "by", "with", "through", "counter", "inter", "off"]);
  /** Joined function words: "allthy" -> "all thy", "offthe" -> "off the" (one split only). */
  function joinedSplits(seg) {
    return seg.replace(/\b[a-z]{4,}\b/g, (tok) => {
      if (isWord(tok) || freq(tok) > 3) return tok;
      if (allHeadwords.has(tok)) return tok; // a headword in its own right ("balloon")
      // A token the word-level repair can fix as one word is one word, not two
      // joined ones ("theus" -> "thus", not "the us"; "ballon" -> "balloon").
      if (classic(tok, isWord) ?? edit(tok, isWord)) return tok;
      if (isWord(tok + "g")) return tok; // truncated "-ing" ("springin"), not verb + "in"
      const splits = [];
      for (let s = 2; s <= tok.length - 2; s++) {
        const a = tok.slice(0, s), b = tok.slice(s);
        if (
          common2(a) && common2(b) && known(a) && known(b) &&
          (FUNCTION_WORDS.has(a) || FUNCTION_WORDS.has(b)) &&
          (b.length >= 3 || FUNCTION_WORDS.has(b)) &&
          !allHeadwords.has(a + "-" + b) && // solid spelling of a hyphenated headword ("aftermost")
          !(PREFIX_PARTS.has(a) && b.length >= 3) // solid prefix compound ("overall")
        )
          splits.push([a, b]);
      }
      if (splits.length !== 1) return tok;
      const out = splits[0].join(" ");
      noteFix(tok, out);
      return out;
    });
  }

  /**
   * A capitalized misreading so frequent it looks like a name: "Tlie" (458x), "Tliis", "Tliey",
   * "Tlic", "Sliak" for "Shak.". Only the "li" -> "h" misreading (with "c" -> "e" after it) is
   * tried, and the result must be a very common word (The, This, They…) or an authority that
   * far outnumbers the token ("Sliak" -> "Shak", "Sliakspeare" -> "Shakspeare"). Real words and
   * names never change: "Slight" and "Climbing" are words, and "Locke" or "Dryden" are no
   * misreading away from anything.
   */
  function recurringCapMisreading(bare, cf) {
    if (!bare.includes("li")) return null;
    const step1 = bare.replace(/li/g, "h");
    for (const c of new Set([step1, step1.replace(/c/g, "e")])) {
      if (c.length < 3) continue;
      const lower = c.toLowerCase();
      if (freq(lower) >= 2000 && isWord(lower)) return c;
      if (capTargets.has(lower) && !names.has(lower) && (capFreq.get(c) ?? 0) >= Math.max(100, 3 * cf)) return c;
    }
    return null;
  }

  function fixToken(tok) {
    if (cache.has(tok)) return cache.get(tok);
    let out = tok;
    const paren = tok.startsWith("(") ? "(" : "";
    const bare = tok.slice(paren.length);
    const lower = bare.toLowerCase();
    if (/^[A-Z]/.test(bare)) {
      const cf = capFreq.get(bare) ?? 0;
      const oneOff = cf <= 1;
      const fragment = /[a-z][A-Z]|^[A-Z]{2,}/.test(bare); // "iMENT", "lCATE": broken headwords
      if (oneOff && !fragment && /[a-z]/.test(bare) && !names.has(lower) && !isWord(lower)) {
        const b = classic(bare, (c) => capTargets.has(c) || commonWord(c)) ?? edit(bare, (c) => capTargets.has(c));
        // "Ufe" is "life": a capital U standing for "li" stays lowercase.
        if (b) out = paren + (bare.startsWith("U") && b.startsWith("li") ? b : b[0].toUpperCase() + b.slice(1));
      } else if (cf < 20 && !fragment && /[a-z]/.test(bare) && !names.has(lower) && !isWord(lower) && !CAP_PROTECT.has(lower)) {
        // A capitalized misreading the OCR repeats ("Tlie", "Tliou") is fixed toward a
        // common word when the candidate overwhelms its capitalized frequency.
        // Authorities recur 20+ times and stay protected by the cf bound.
        const b = classic(bare, (c) => capTargets.has(c) || commonWord(c), cf) ?? recurringCapMisreading(bare, cf);
        if (b) out = paren + (bare.startsWith("U") && b.startsWith("li") ? b : b[0].toUpperCase() + b.slice(1));
      } else if (cf >= 20 && !fragment && !names.has(lower) && !known(lower) && !CAP_PROTECT.has(lower)) {
        const b = recurringCapMisreading(bare, cf);
        if (b) out = paren + b;
      }
    } else if (!isWord(lower) && !allHeadwords.has(lower) && !(paren && isWord(lower))) {
      // A token that is a headword in its own right ("tench", "stye", "sigma") is a
      // real word even when the trusted-headword filter excluded it.
      // An authority whose capital "W" the OCR read as "ff" ("ffiseman", "ffalton",
      // "ffoodward") is that authority, capitalized again.
      const authority = /^ff[a-z]{3,}$/.test(tok) && (capFreq.get("W" + tok.slice(2)) ?? 0) >= 20 ? "W" + tok.slice(2) : null;
      const b = authority ?? classic(tok, isWord) ?? edit(tok, isWord) ?? editStrong(tok, isWord);
      if (b) out = b;
    }
    cache.set(tok, out);
    return out;
  }

  /** Split a paragraph into bracket spans and outside text (depth-aware; a stray "]" stays outside). */
  function segmentsOf(text) {
    const segs = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "[") {
        if (depth === 0) {
          if (i > start) segs.push({ text: text.slice(start, i), bracket: false });
          start = i;
        }
        depth++;
      } else if (text[i] === "]" && depth > 0) {
        depth--;
        if (depth === 0) {
          segs.push({ text: text.slice(start, i + 1), bracket: true });
          start = i + 1;
        }
      }
    }
    if (start < text.length) {
      const tail = text.slice(start);
      // An unclosed "[" protects the rest only when the paragraph is an etymology (it opens
      // with the bracket). A stray mid-definition "[" ("to the [jicrijihery, and hence the
      // semidiameter of tlie circle") shields just its own word; the rest is still repaired.
      if (depth > 0 && start > 0) {
        const word = tail.match(/^\[\S*/)[0];
        segs.push({ text: word, bracket: true });
        if (word.length < tail.length) segs.push({ text: tail.slice(word.length), bracket: false });
      } else segs.push({ text: tail, bracket: depth > 0 });
    }
    return segs;
  }

  /**
   * Headword echo: inside an entry, a known word one look-alike/confusion substitution
   * from the headword, far rarer than the headword and not an inflection of it, is the
   * headword misread ("tost" for "lost" in LOST). Real neighbours stay: "lake" in TAKE
   * is too common to be an echo, and "fell"/"held"/"came" are inflections of their keys.
   */
  function headwordEcho(tok, key, prevText = "") {
    if (!key || key.length < 4) return null;
    const paren = tok.startsWith("(") ? "(" : "";
    const t = tok.slice(paren.length).toLowerCase();
    if (t === key || t.length !== key.length || !/^[a-z]+$/.test(t)) return null;
    if (!isWord(t) || (scripture.get(t) ?? 0) > 2) return null;
    if (score(key) < 20 * Math.max(score(t), 1)) return null;
    if (lemmas(t).includes(key)) return null;
    // Contexts where the neighbour word is doing its own work: an etymon after a
    // language abbreviation ("Sax. leas"), a listed inflection ("pret. and pp. smelled,
    // smelt"), or a verb infinitive of a different headword ("to qualify" in QUALITY).
    if (/\b(?:Sax|L|Gr|Fr|D|G|Sw|Dan|Russ|It|Sp|Port|Arm|Heb|W|Ir|Qu|Goth|Eng)\.\s*$/.test(prevText)) return null;
    if (/pret\.|pp\./.test(prevText.slice(-30))) return null;
    if (/\bto\s+$/.test(prevText) && allHeadwords.has(t)) return null;
    let diff = -1;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === key[i]) continue;
      if (diff >= 0) {
        diff = -2;
        break;
      }
      diff = i;
    }
    // A "c" in the text where the key has "e" means the key is the misreading (EMPLASTIE,
    // ARISTOCRATIE, DOMESTIE): the text's "emplastic" is right.
    if (diff >= 0 && t[diff] === "c" && key[diff] === "e") return null;
    if (diff >= 0 && looksAlike(t[diff], key[diff])) return paren + key;
    for (const [from, to] of CONFUSIONS)
      for (let i = t.indexOf(from); i >= 0; i = t.indexOf(from, i + 1))
        if (t.slice(0, i) + to + t.slice(i + from.length) === key) return paren + key;
    return null;
  }

  const multiMemo = new Map();
  const LANG_ANY = /\b(?:Sax|L|Lat|Gr|Fr|D|G|Sw|Dan|Russ|It|Sp|Port|Arm|Heb|W|Ir|Qu|Goth|Eng|Ar|Ch|Syr|Pers|Teut|Ice|Norm|Sans|Corn|Scot|Old)\./;
  const LANG_BEFORE = /\b(?:Sax|L|Lat|Gr|Fr|D|G|Sw|Dan|Russ|It|Sp|Port|Arm|Heb|W|Ir|Qu|Goth|Eng|Ar|Ch|Syr|Pers|Teut|Ice|Norm|Sans|Corn|Arm|Scot|Old)\.\s*$/;

  function repairSegment(seg, headwordKey = null) {
    let s = seg;
    s = joinSplits(s);
    s = hyphenJunk(s);
    s = gluedPunct(s);
    s = joinedSplits(s);
    return s.replace(/\(?[A-Za-z^«£017]*[A-Za-z][A-Za-z^«£017]*/g, (tok, offset, whole) => {
      if (tok.replace(/^\(/, "").length < 3) return tok;
      const isLower = /^[a-z]/.test(tok);
      if (isLower) {
        seen.tokens++;
        if (!isWord(tok.toLowerCase())) seen.unknownBefore++;
      }
      // A piece of a pronunciation respelling ("uncup'pled", "spott.'d", "enli'vn") is not a
      // word on its own: an accent mark splits it, so a "fix" of the piece garbles the
      // pronunciation ("uncap'pled"). Contractions and possessives ("'s", "'t") are not this.
      const after = whole.slice(offset + tok.length, offset + tok.length + 6);
      let respelling = /^\.['’][a-z]|^['’](?!(?:s|t|re|ve|ll|d|m)\b)[a-z]/.test(after) || /[a-z]['’]$/.test(whole.slice(Math.max(0, offset - 2), offset));
      // …but "ol'tlie" is "of the" with a glued apostrophe: a fix to a very common word stands.
      if (respelling && freq(fixToken(tok).toLowerCase()) >= 2000) respelling = false;
      let fixed = respelling ? tok : fixToken(tok);
      // The echo check is entry-specific, so it runs outside fixToken's cache.
      if (fixed === tok && isLower && !respelling) fixed = headwordEcho(tok, headwordKey, whole.slice(Math.max(0, offset - 40), offset)) ?? tok;
      // Several misreadings in one word. Not for a foreign word right after its language
      // ("Sp. coqueta", "L. lapidis"), nor for a piece of a hyphenated or accented word, nor for
      // the species of a Latin name ("Mergus minuius").
      const before = whole.slice(Math.max(0, offset - 30), offset);
      const latinName = /[^.!?]\s[A-Z][a-z]+\s$/.test(before) && /(?:us|um|is|a|ae|i)$/.test(tok);
      if (fixed === tok && isLower && !respelling && !latinName && !/[-'’]$/.test(before) && !/^[-'’]/.test(whole.slice(offset + tok.length)) && !LANG_BEFORE.test(before.slice(-12))) {
        if (!multiMemo.has(tok)) multiMemo.set(tok, isWord(tok.toLowerCase()) || allHeadwords.has(tok.toLowerCase()) ? null : multi(tok, isWord));
        const m = multiMemo.get(tok);
        if (m) {
          fixed = (tok.startsWith("(") ? "(" : "") + m;
          // SHOW_MULTI=1 lists every multi-slip repair in context, for reviewing its precision.
          if (process.env.SHOW_MULTI) console.log(`  multi ${tok} -> ${m} [${multiInfo}] …${whole.slice(Math.max(0, offset - 30), offset + tok.length + 30)}…`);
        }
      }
      // A Latin set phrase is not English to repair ("sui generis" is not "sui generic").
      if (fixed !== tok && /\b(?:sui|ad|ex|per|inter|sine)\s$/.test(before)) fixed = tok;
      if (fixed !== tok) noteFix(tok, fixed);
      if (isLower && !isWord(fixed.replace(/^\(/, "").toLowerCase())) seen.unknownAfter++;
      return fixed;
    });
  }

  /**
   * A "p" read as bracket marks: "|)erson", "ap])lied", "s))ecies", and with the space before it
   * lost, "of])lants" -> "of plants". Runs before bracket parsing, since the "]" would otherwise
   * read as an etymology closing. Changed only when the result is a known word.
   */
  function bracketP(text) {
    return text.replace(/([A-Za-z]*)(?:\]\)|\|\)|\)\)|\]\|)([a-z]+)(?=[\s,.;:!?)]|$)/g, (m, a, b, offset, whole) => {
      const lowA = a.toLowerCase();
      let out = null;
      if (known(lowA + "p" + b)) out = a + "p" + b;
      // Two words only when the first is a real word on its own ("of])lants", not "im|)ul").
      else if (a && (scripture.has(lowA) || FUNCTION_PARTS.has(lowA)) && b.length >= 3 && known("p" + b)) out = a + " p" + b;
      // "goods;))ractice": the mark also took the space after the punctuation.
      if (out && !a && /[,;:]$/.test(whole.slice(0, offset))) out = " " + out;
      if (!out) return m;
      noteFix(m, out);
      return out;
    });
  }

  /**
   * English prose inside an etymology bracket ("This seems to be a diflerent word", "witli",
   * "iised"). Etymons are foreign, so only a misreading from BRACKET_CONFUSIONS that yields a
   * common English word is fixed, and never a word right after its language ("Sax. treowth").
   */
  const BRACKET_CONFUSIONS = [["li", "h"], ["tl", "th"], ["fl", "ff"], ["ii", "u"], ["ii", "n"], ["rn", "m"], ["cl", "d"]];
  function bracketEnglish(seg) {
    return seg.replace(/\b[a-z]{4,}\b/g, (tok, offset, whole) => {
      if (isWord(tok) || LANG_BEFORE.test(whole.slice(Math.max(0, offset - 12), offset))) return tok;
      // Pieces of a broken word ("clo.se", "-tion") are not words to fix.
      if (/^(?:[-'’]|\.[a-z])/.test(whole.slice(offset + tok.length)) || /(?:[-'’]|[a-z]\.)$/.test(whole.slice(0, offset))) return tok;
      const found = new Set();
      for (const [from, to] of BRACKET_CONFUSIONS)
        for (let i = tok.indexOf(from); i >= 0; i = tok.indexOf(from, i + 1)) {
          const c = tok.slice(0, i) + to + tok.slice(i + from.length);
          if (known(c) && freq(c) >= 100) found.add(c);
        }
      const b = best(found);
      if (!b || score(b) < 10 * Math.max(freq(tok), 1)) return tok;
      noteFix(tok, b);
      return b;
    });
  }

  /**
   * Recurring misreadings of text the page prints the same way every time: authority and citation
   * abbreviations ("Encye." for "Encyc.", "Proy. xv." for "Prov. xv."), Webster's bracket notes
   * ("[.Vot in use.]", "[Lattle used.]") and a few short words ("trom", "whicl"). Runs on the whole
   * paragraph, brackets included, since the notes and "[F'r." live inside brackets.
   */
  function fixedText(text) {
    const sub = (re, fn) => {
      text = text.replace(re, (...a) => {
        const out = fn(...a);
        if (out !== a[0]) noteFix(a[0], out);
        return out;
      });
    };
    // Encyc. (Encyclopedia) and Cyc.: "Encye.", "Encyce.", "Eneye.", "Enceyc.", "Cye.".
    sub(/\bE[nm](?=[ceyo]*y)[ceyo]{2,5}\./g, () => "Encyc.");
    sub(/\bCye\./g, () => "Cyc.");
    // [Not in use.], [Not used.], [Not now used.], [Little used.] with the first word misread
    // ("[.Vot used.]", "[Vol in use.]", "[ot in use.]", "[Zattle used.]"), a "(" sometimes read for
    // the "[" or left before it.
    // The closing "]" may be lost at the paragraph's end or before the next sentence ("[.Vot used.
    // Robinson."); a comma inside the note ("[Not in use, except…") leaves it alone.
    sub(/(?:\(\[\(?|\[\{?\(?|\()([^\s[\]()]{1,8}) (in use|used|now used|much used)(?:\.?[\])]|[.,]?\s*$|\.(?= [A-Z]))/g, (m, word, rest, offset, whole) => {
      const w = word.replace(/[.,/'(^>{]/g, "");
      let fixed = null;
      if (w.length >= 1 && w.length <= 5 && /^[NVWMJjAYXT]{0,3}[ob)0eir]?[tlibfr]{0,2}e?$/.test(w) && !/^(?:Mob|Toil|Vie)$/.test(w)) fixed = "Not";
      else if (rest === "used" && w.length >= 4 && w.length <= 7 && /^[LZTUlJIa]/.test(w) && /tt|tl|ti|lt|ll/.test(w) && /(?:[lt]e|tl)$/.test(w)) fixed = "Little";
      if (!fixed || (fixed === word && m.startsWith("[") && /\.[\]]$/.test(m))) return m;
      // Unclosed, the note may go on ("[Not used. See Task.]"): close it only if no "]" follows.
      const open = !/[\])]$/.test(m) && /^[^[]*\]/.test(whole.slice(offset + m.length));
      return `[${fixed} ${rest}.${open ? "" : "]"}` + (/\s$/.test(m) ? " " : "");
    });
    sub(/\[F'r\./g, () => "[Fr.");
    sub(/\bwhicl\b/g, () => "which");
    // "from", but not a word right after its language ("W. fron") or a word piece ("saf- fron,").
    // After a language it is "from" only when another language or "the" follows ("Fr. trom L.").
    sub(/\b(trom|fron)(?= [A-Za-z(])/g, (m, w, offset, whole) =>
      LANG_BEFORE.test(whole.slice(Math.max(0, offset - 12), offset)) && !/^ (?:L|Gr|Fr|Sax|Lat|the)\b/.test(whole.slice(offset + m.length)) ? m : "from");
    // Ibid., unless a chapter follows ("Ibm. i. 14" is a misread "Gen.").
    sub(/\bIbm\.(?!\s+[ivxlcIVXLC]+[.,\s])/g, () => "Ibid.");
    // Proverbs and Revelation, before a chapter or at the end ("Sp. rey" is lowercase).
    sub(/\b(Proy|Rey)\.(?=\s+[ivxlcIVXLC]+\b|\s*$)/g, (m, w) => (w === "Proy" ? "Prov." : "Rev."));
    return tionSplits(text);
  }

  /** "-tion" split off its word at a line break: "posi tion", "satisfac- | tion", "por: tion". */
  function tionSplits(text) {
    return text.replace(/(?<![A-Za-z«^])([A-Za-z]?[a-z]{2,})[.:~-]{0,2}(?: \|)? tion\b/g, (m, a) => {
      if (!isWord((a + "tion").toLowerCase())) return m;
      noteFix(m, a + "tion");
      return a + "tion";
    });
  }

  // Short words run together, the space lost: "Itis", "ofa", "inthe", "Asmall". "Isa." is
  // Isaiah and "Apiece" a word, so neither is here. In brackets ("ina", "isa", "ofa", "asin" can
  // be foreign forms or pieces), only after an English word.
  const FUSED = {
    Itis: "It is", itis: "it is", ofthe: "of the", inthe: "in the", tothe: "to the", asthe: "as the",
    witha: "with a", froma: "from a", asmall: "a small", notin: "not in",
    ofa: "of a", Ofa: "Of a", ina: "in a", isa: "is a", asin: "as in",
  };
  const FUSED_SHORT = new Set(["ofa", "Ofa", "ina", "isa", "asin"]);
  const A_FUSED = ["small", "species", "state", "kind", "name", "term", "large", "bird", "person", "place", "sort", "plant", "speaker"];
  const fusedRe = new RegExp(String.raw`\b(?:${Object.keys(FUSED).join("|")}|Ina(?= [a-z])|A(?:${A_FUSED.join("|")}))\b`, "g");
  function fusedWords(seg, bracket) {
    return seg.replace(fusedRe, (tok, offset, whole) => {
      if (bracket) {
        // Not in a clause that cites a language ("Sax. is, isa; G. eis"): there it is an etymon.
        const clause = whole.slice(0, offset).split(/[;:[\]]/).pop();
        if (LANG_ANY.test(clause)) return tok;
        const prev = clause.match(/([A-Za-z]{2,})\s+$/);
        const next = whole.slice(offset + tok.length).match(/^ ([a-z]+)/);
        if (FUSED_SHORT.has(tok) && !(prev && isWord(prev[1].toLowerCase()) && next && isWord(next[1]))) return tok;
      }
      const out = FUSED[tok] ?? (tok === "Ina" ? "In a" : "A " + tok.slice(1));
      noteFix(tok, out);
      return out;
    });
  }

  const SHAK_VARIANTS = ["Shah", "Shale", "Shali", "Shok"];
  const KNOWN_AUTHORITIES = ["Dryden", "Milton", "Pope", "Locke", "Bailey", "Spenser", "Boyle"];

  /** Repair a paragraph. Bracketed text is left as is. */
  function repair(text, headwordKey = null) {
    text = fixedText(bracketP(text));
    const segs = segmentsOf(text);
    const parts = segs.map((seg) => (seg.bracket ? bracketEnglish(fusedWords(seg.text, true)) : repairSegment(fusedWords(seg.text, false), headwordKey)));
    // Context fixes, outside brackets only.
    for (let i = 0; i < parts.length; i++) {
      if (segs[i].bracket) continue;
      let s = parts[i];
      // "thou shall" is always "thou shalt" in Webster's quotations.
      s = s.replace(/\b(thou) (shall)\b/gi, (m, a, b) =>
        (a[0] === "T" ? "Thou" : "thou") + " " + (b === "SHALL" ? "SHALT" : "shalt"),
      );
      // A Shakespeare attribution the OCR read as Shah/Shale/Shali/Shok, in attribution
      // position (paragraph-final, or right before another authority), is "Shak.".
      // In the SHAH entry itself the word is the subject, not an attribution.
      if (headwordKey !== "shah") {
        const beforeAuth = new RegExp(`\\b(?:${SHAK_VARIANTS.join("|")})\\.? (?=(?:${KNOWN_AUTHORITIES.join("|")})\\b)`, "g");
        s = s.replace(beforeAuth, () => {
          noteFix("Shah", "Shak.");
          return "Shak. ";
        });
        if (i === parts.length - 1) {
          s = s.replace(new RegExp(`\\b(?:${SHAK_VARIANTS.join("|")})\\.?\\s*$`), () => {
            noteFix("Shah", "Shak.");
            return "Shak.";
          });
        }
      }
      parts[i] = s;
    }
    // Again after the word repair, for a tail that was itself misread ("posi tioii").
    let out = tionSplits(parts.join(""));
    // A paragraph that is only an attribution ("Popi.") is that authority misread:
    // the best capitalized target within one substitution or deletion.
    const lone = out.trim().match(/^([A-Z][a-z]{2,})(\.?)$/);
    if (lone && !capTargets.has(lone[1].toLowerCase()) && !names.has(lone[1].toLowerCase())) {
      const t = lone[1].toLowerCase();
      const tokenCap = Math.max(capFreq.get(lone[1]) ?? 0, 1);
      // Candidates are recurring authorities, not scripture names or sentence-start
      // common words: real surnames one edit away ("Cotton", "Ames", "Ward") must not
      // be "fixed" into "Wotton", "James" or "Hard". The authority must recur at
      // least 30x as often as the garble ("Popi" 5 -> "Pope" 1613).
      const candCap = (c) => capFreq.get(c[0].toUpperCase() + c.slice(1)) ?? 0;
      let best = null;
      let runnerUp = 0;
      for (const c of capTargets) {
        if (names.has(c) || candCap(c) < 20 || candCap(c) < 30 * tokenCap) continue;
        if (Math.abs(c.length - t.length) > 1) continue;
        let d = 0;
        if (c.length === t.length) {
          for (let k = 0; k < t.length; k++) if (c[k] !== t[k]) d++;
        } else {
          const [short, long] = c.length < t.length ? [c, t] : [t, c];
          let k = 0;
          while (k < short.length && short[k] === long[k]) k++;
          d = short.slice(k) === long.slice(k + 1) ? 1 : 2;
        }
        if (d !== 1) continue;
        if (!best || candCap(c) > candCap(best)) {
          runnerUp = best ? candCap(best) : runnerUp;
          best = c;
        } else if (candCap(c) > runnerUp) runnerUp = candCap(c);
      }
      if (best && candCap(best) > runnerUp) {
        noteFix(lone[1], best);
        out = best[0].toUpperCase() + best.slice(1) + lone[2];
      }
    }
    return out;
  }

  /** For tuning: what multi() makes of a token, and the nearest words with their OCR cost. */
  function probe(tok) {
    const t = tok.toLowerCase();
    multiCandidates(t);
    const ranked = multiCandidates(t)
      .map((c) => [c, ocrCost(t, c, 4, true)])
      .filter(([, c]) => c < 4)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 5);
    return `${tok} -> ${multi(tok, isWord)} (${ranked.map(([c, k]) => `${c}:${k}`).join(" ")})`;
  }

  return { repair, fixes: () => fixes, stats: () => seen, isWord, probe, sample: () => changes ?? [] };
}
