// Parsing the OCR text of the words-only hymnals in scripts/lib/hymnals.mjs into hymns, stanzas
// and lines. Pure functions (tested in hymns-parse.test.ts); the build is scripts/build-hymns.mjs.
//
// Two layouts:
// - "lds" (Sacred Hymns and Spiritual Songs): each hymn opens with "HYMN 57. (C.M.)" and a
//   "Psalmody No. 125." line, stanzas are numbered from 1, and an author line ("Leonard Bacon.")
//   may close the hymn. Long lines that did not fit the narrow column are finished on the line
//   below, or their last word is set at the right of a neighbouring line after a "[" ("forth; [ turning,").
// - "gh" (Gospel Hymns Consolidated): each hymn opens with its number on a line of its own and a
//   first word in capitals ("I NEED Thee every hour"); stanzas from 2 are numbered; a refrain may be
//   marked "Cho.". OCR reads the opening quotation mark as "44" or "14".

const ROMAN_JUNK = /^[^A-Za-z0-9"'‘’“”(]+/;

/** Share of letters among the non-space characters. */
const letterShare = (l) => {
  const s = l.replace(/\s/g, "");
  return s ? s.replace(/[^A-Za-z]/g, "").length / s.length : 0;
};

/** OCR noise lines: specks, staff fragments, library stamps. */
export function isNoise(l) {
  const t = l.trim();
  if (!t) return true;
  const letters = t.replace(/[^A-Za-z]/g, "");
  if (letters.length < 2) return true;
  if (letterShare(t) < 0.6) return true;
  // A single short token without vowels or with mixed case junk ("Cas", "ie" alone on a line).
  if (!/\s/.test(t) && letters.length <= 3 && !/^(I|O|Oh|Ah|Lo|Amen)[.,!;:]?$/i.test(t)) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------
// Splitting a book into hymns

/**
 * @param {string} text  the OCR text of the book
 * @returns {{ n: number, meter?: string, lines: string[] }[]}  hymn bodies, page furniture removed
 */
export function splitLds(text) {
  const all = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  // Hymns run until the index of first lines.
  let end = all.findIndex((l) => /^INDEX\b.*FIRST/i.test(l));
  if (end < 0) end = all.length;
  const isPsalmody = (l) => /^\W{0,3}P[sa]a?[lI1]m[oa]dy\b/i.test(l) || /^\W{0,3}Psal/i.test(l) || /\blmody\s+No\b/i.test(l);
  const headingNum = (l) => {
    const m = l.match(/^\W{0,3}H\s?[YVX¥]\s?M\s?N\W{0,3}([0-9OIlSB]{1,3})\b/i);
    return m ? Number(m[1].replace(/O/g, "0").replace(/[Il]/g, "1").replace(/S/g, "5").replace(/B/g, "8")) : null;
  };
  const isMeterLine = (l) => /^\W{0,3}H\s?[YVX¥]\s?M\s?N\b/i.test(l) || (/\((?:[^)]*\b[CLSP]\.?\s?M\b|[^)]*[’'‘]s\b)[^)]*\)\.?\s*$/.test(l) && l.length < 40);
  const starts = [];
  let prev = 0;
  for (let i = 0; i < end; i++) {
    const l = all[i];
    let isHead = false;
    if (/^\W{0,3}H\s?[YVX¥]\s?M\s?N\b/i.test(l)) isHead = true;
    else if (isMeterLine(l) && i + 1 < end && isPsalmody(all[i + 1])) isHead = true;
    else if (isPsalmody(l) && i > 0 && !starts.some((s) => s.i >= i - 4)) {
      // Heading line lost entirely: the "Psalmody No." line opens the hymn.
      isHead = true;
    }
    if (!isHead) continue;
    if (starts.length && starts[starts.length - 1].i >= i - 4) continue; // same heading, two lines
    if (prev === 0 && !(headingNum(l) === 1)) {
      // Before the first hymn: preface and contents.
      if (headingNum(l) !== 1) continue;
    }
    const read = headingNum(l);
    const n = read !== null && read > prev && read <= prev + 3 ? read : prev + 1;
    const meter = l.match(/\(([^)]*)\)/)?.[1]?.trim();
    starts.push({ i, n, meter });
    prev = n;
  }
  const hymns = [];
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k].i + 1;
    const to = k + 1 < starts.length ? starts[k + 1].i : end;
    const lines = [];
    for (let i = from; i < to; i++) {
      const l = all[i];
      if (isPsalmody(l) || /^\d{1,3}$/.test(l)) continue; // tune reference, page number
      if (isNoise(l)) continue;
      lines.push(l);
    }
    const meter = canonicalMeter(starts[k].meter);
    hymns.push({ n: starts[k].n, ...(meter ? { meter } : {}), lines });
  }
  return hymns;
}

const tidyMeter = (m) =>
  m
    .replace(/[’‘`]/g, "'")
    .replace(/^\./, "")
    .replace(/\s+/g, " ")
    .replace(/\.$/, ".")
    .trim();

/** Letters only, lower case: for comparing first lines across OCR slips. */
const squash = (s) => s.toLowerCase().replace(/[^a-z]/g, "");

/** Share of the shorter string's character bigrams found in the longer one. */
export function similarity(a, b) {
  if (!a || !b) return 0;
  const grams = (s) => {
    const m = new Map();
    for (let i = 0; i + 1 < s.length; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) ?? 0) + 1);
    return m;
  };
  const [x, y] = a.length <= b.length ? [grams(a), grams(b)] : [grams(b), grams(a)];
  let hit = 0;
  let total = 0;
  for (const [g, c] of x) {
    total += c;
    hit += Math.min(c, y.get(g) ?? 0);
  }
  return total ? hit / total : 0;
}

/**
 * Gospel Hymns: page numbers and hymn numbers are both alone on a line, and the scan repeats some
 * pages, so hymns are found by their first lines as the book's own index gives them. A hymn opens at
 * a line in capitals whose start matches the index's first line for a nearby number.
 * @param {string} text  the OCR text of the book
 * @param {Map<number, string>} index  number -> first line (readIndex)
 * @returns {{ n: number, lines: string[] }[]}
 */
export function splitGh(text, index) {
  const all = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  let end = all.findIndex((l, i) => i > 100 && /^(\d+\s+)?_?\^?\s*INDEX\.?\s*(\d+)?$/.test(l));
  if (end < 0) end = all.length;
  const isHead = (l) => /^.?.?ospel Hymns/i.test(l) || /Hymns Consolidated\.?$/i.test(l);
  const keys = [...index].map(([n, line]) => ({ n, key: squash(line).slice(0, 22) })).filter((x) => x.key.length >= 8);
  const byStart = new Map(); // first two letters -> keys, to compare only plausible lines
  for (const k of keys) for (const p of [k.key.slice(0, 2), k.key.slice(1, 3)]) byStart.set(p, [...(byStart.get(p) ?? []), k]);
  // Where each hymn opens: the best-matching index line, if it matches well.
  const opens = [];
  for (let i = 0; i < end; i++) {
    const l = all[i];
    if (!/[A-Z]{2,}/.test(l.slice(0, 14))) continue; // first word in capitals
    const here = squash(l + " " + (all[i + 1] ?? "")).slice(0, 26);
    let best = null;
    const cands = new Set([...(byStart.get(here.slice(0, 2)) ?? []), ...(byStart.get(here.slice(1, 3)) ?? []), ...(byStart.get(here.slice(2, 4)) ?? [])]);
    for (const k of cands) {
      const sc = similarity(k.key, here.slice(0, k.key.length + 2));
      if (!best || sc > best.sc) best = { n: k.n, sc };
    }
    if (best && best.sc >= 0.72) opens.push({ i, n: best.n, sc: best.sc });
  }
  // Openings from the printed numbers: a number alone on a line, then a line in capitals.
  for (let i = 0; i < end; i++) {
    const m = all[i].match(/^(\d{1,3})\s*\.?$/);
    if (!m) continue;
    let j = i + 1;
    while (j < end && (isNoise(all[j]) || isHead(all[j]))) j++;
    if (j < end && /[A-Z]{2,}/.test(all[j].slice(0, 14))) opens.push({ i: j, n: Number(m[1]), sc: 0.5 });
  }
  // Best chain: openings in page order with rising numbers, scored by how sure each is (an opening
  // both numbered and matching the index counts most), with small number gaps preferred. Page numbers
  // (much smaller than the hymn numbers around them) can't join the chain.
  const cand = new Map();
  for (const o of opens) {
    const key = `${o.i}:${o.n}`;
    const had = cand.get(key);
    cand.set(key, had ? { ...had, sc: had.sc + o.sc } : o);
  }
  const list = [...cand.values()].sort((a, b) => a.i - b.i || a.n - b.n);
  const best = list.map((o) => o.sc);
  const prev = list.map(() => -1);
  for (let b = 0; b < list.length; b++)
    for (let a = 0; a < b; a++) {
      const gap = list[b].n - list[a].n;
      if (list[a].i >= list[b].i || gap < 1) continue;
      const v = best[a] + list[b].sc - 0.03 * Math.min(gap - 1, 20);
      if (v > best[b]) {
        best[b] = v;
        prev[b] = a;
      }
    }
  let at = best.indexOf(Math.max(...best));
  const ordered = [];
  for (; at >= 0; at = prev[at]) ordered.push(list[at]);
  ordered.reverse();
  const hymns = [];
  for (let k = 0; k < ordered.length; k++) {
    const from = ordered[k].i;
    // A hymn ends at the next opening, kept or not: a rejected one starts a repeated page.
    let to = k + 1 < ordered.length ? ordered[k + 1].i : end;
    for (const o of list) if (o.i > from && o.i < to && o.n !== ordered[k].n) to = o.i;
    const lines = [];
    for (let i = from; i < to; i++) {
      const l = all[i];
      if (isHead(l) || /^\d{1,3}\s*\.?$/.test(l)) continue;
      if (/^[A-Z][A-Z .,]*\s+[LCSP]\.\s?M\.?$/.test(l) || /^[LCSP]\.\s?M\.?$/.test(l)) continue; // "DOXOLOGY. L. M."
      if (isNoise(l)) continue;
      lines.push(l);
    }
    hymns.push({ n: ordered[k].n, lines: dropRepeats(lines) });
  }
  return hymns;
}

/** Indices of a longest strictly increasing subsequence. */
function longestIncreasing(xs) {
  const tails = [];
  const prev = new Array(xs.length).fill(-1);
  for (let i = 0; i < xs.length; i++) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[tails[mid]] < xs[i]) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  const out = [];
  for (let i = tails[tails.length - 1]; i !== undefined && i >= 0; i = prev[i]) out.push(i);
  return out.reverse();
}

/** A run of lines that repeats the run just before it (the scan shows a page twice) is dropped. */
export function dropRepeats(lines) {
  const sq = lines.map(squash);
  const same = (a, b) => sq[a].length >= 6 && (sq[a] === sq[b] || similarity(sq[a], sq[b]) > 0.85);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    // Does a copy of the lines from i start a little later, right after the original run ends?
    let dropped = false;
    for (let j = i + 4; j < Math.min(lines.length, i + 70); j++) {
      if (!same(i, j)) continue;
      const len = j - i;
      let hit = 0;
      for (let k = 0; k < len && j + k < lines.length; k++) if (same(i + k, j + k)) hit++;
      if (hit >= Math.max(4, len * 0.7)) {
        out.push(...lines.slice(i, j));
        i = j + len - 1;
        dropped = true;
        break;
      }
    }
    if (!dropped) out.push(lines[i]);
  }
  return out;
}

/** The first-line index at the back of a book: number -> first line as printed there. */
export function readIndex(text, layout) {
  const all = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim());
  const start = layout === "lds" ? all.findIndex((l) => /^INDEX\b.*FIRST/i.test(l)) : all.findIndex((l, i) => i > 100 && /INDEX\.?\s*(\d+)?$/.test(l) && /^(\d+\s+)?_?\^?\s*INDEX/.test(l));
  const out = new Map();
  if (start < 0) return out;
  const stop = layout === "lds" ? all.findIndex((l, i) => i > start && /^INDEX\b/i.test(l) && !/FIRST/i.test(l)) : all.length;
  for (const l of all.slice(start + 1, stop < 0 ? all.length : stop)) {
    const m = l.match(/^(.*?[A-Za-z!?,;'’"].*?)[\s.…,_-]*\b(\d{1,3})(?:-\d{1,3})?\s*\.?$/);
    if (!m) continue;
    const n = Number(m[2]);
    const line = m[1].replace(/[\s.…_]+$/, "").trim();
    if (letterShare(line) < 0.6 || line.length < 4) continue;
    if (!out.has(n)) out.set(n, line);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Stanzas and lines

const DIGITISH = { "1": 1, i: 1, I: 1, l: 1, a: 1, "|": 1, "2": 2, Z: 2, "3": 3, "8": 3, "4": 4, "5": 5, S: 5, s: 5, "6": 6, b: 6, G: 6, "7": 7, "9": 9 };

/** A line that opens stanza `expected` ("3 No more…", or "8 No more…" with the 3 misread). */
function stanzaStart(l, expected) {
  const m = l.match(/^[_\-–—|'‘“".,\s]*(?:[a-z]\s)?(\d{1,2}|[iIlaZSsbG8|])[.,]?\s+(?=["'‘“(]?[A-Z])/);
  if (!m) return null;
  const tok = m[1];
  const value = /^\d+$/.test(tok) ? Number(tok) : DIGITISH[tok];
  // A misread digit only counts where it is the number we expect; "8" is 3 or 8.
  if (value === expected || (tok === "8" && expected === 8)) return { rest: l.slice(m[0].length) };
  // A printed number that is not the one we expect (one stanza number lost, or misread "9" for 2):
  // still a new stanza, numbered in sequence.
  if (/^\d+$/.test(tok) && value >= 1 && value <= 12) return { rest: l.slice(m[0].length) };
  return null;
}

/**
 * Hymn body lines -> stanzas of printed lines (still unjoined). An author line at the end is split off.
 * @param {string[]} lines
 * @param {"lds" | "gh"} layout
 */
export function toStanzas(lines, layout, known = () => true) {
  const body = [...lines];
  let author;
  if (layout === "lds" && body.length > 2) {
    // The author closes the hymn, sometimes followed by a speck or two the noise filter kept.
    for (let back = 1; back <= 3 && back < body.length; back++) {
      const at = body.length - back;
      const line = scrub(cleanLine(body[at]), known, false).line.replace(/^[_\-–—|'‘.,\s]+/, "").replace(/\s*\.(?:\s*\.)+$/, ".");
      const prevEnds = /[.!?;,]\W*$/.test(body[at - 1] ?? "");
      const surname = /^[A-Z][a-z]{3,}\.$/.test(line) && prevEnds && !known(line.slice(0, -1).toLowerCase()); // "Kirkham."
      if (isAuthorLine(line) || surname) {
        if (body.slice(at + 1).every((l) => l.split(/\s+/).length <= 3 || !scrub(cleanLine(l), known).line)) {
          author = line.replace(/[.,]+$/, "");
          body.splice(at);
        }
        break;
      }
    }
  }
  const stanzas = [];
  let cur = { lines: [] };
  let expected = layout === "gh" ? 2 : 1;
  for (const raw of body) {
    let l = raw;
    if (layout === "gh") l = l.replace(/^(?:44|14|4\(|u|"\s)\s*(?=[A-Z])/, "“");
    const cho = l.match(/^C\s?h\s?o\s?(?:rus)?\s?[.:,]\s*(.*)$/i) || l.match(/^(?:Refrain|Ref)\s?[.:]\s*(.*)$/i);
    if (cho) {
      if (cur.lines.length) stanzas.push(cur);
      cur = { cho: true, lines: cho[1] ? [cho[1]] : [] };
      continue;
    }
    const s = stanzaStart(l, expected);
    if (s && (cur.lines.length || stanzas.length || expected > 1)) {
      if (cur.lines.length) stanzas.push(cur);
      cur = { n: expected, lines: [s.rest] };
      expected++;
      continue;
    }
    if (s && expected === 1) {
      cur = { n: 1, lines: [s.rest] };
      expected = 2;
      continue;
    }
    cur.lines.push(l);
  }
  if (cur.lines.length) stanzas.push(cur);
  if (stanzas.length && stanzas[0].n === undefined && !stanzas[0].cho) stanzas[0].n = 1;
  return { stanzas, ...(author ? { author } : {}) };
}

const CONNECTORS = new Set(["of", "and", "the", "de", "von", "van", "by", "in", "from", "&"]);
/** "Leonard Bacon.", "Stewart's Collection.", "W. W. Phelps.", "Parley P. Pratt." */
export function isAuthorLine(l) {
  const t = l.trim();
  if (!/[.,]$/.test(t) || t.length > 48) return false;
  const words = t.replace(/[.,]+$/, "").split(/\s+/);
  if (words.length > 6) return false;
  if (/^\d/.test(t)) return false;
  let caps = 0;
  for (const w of words) {
    if (CONNECTORS.has(w)) continue;
    if (!/^[A-Z][A-Za-z'’.\-]*,?$/.test(w)) return false;
    caps++;
  }
  // A lone capitalized word is a line of verse ("Amen.") unless it looks like a surname or "Selected".
  return caps >= 2 || /^(Selected|Anon|Anonymous|Unknown)\.?$/i.test(t);
}

/**
 * Printed lines of one stanza -> lines of verse. A printed line that starts lower case finishes the
 * line above; a word set after "[" at the end of a line finishes the next line; a word broken with a
 * hyphen at a line end is joined when the joined word is known.
 * @param {string[]} printed
 * @param {(w: string) => boolean} known  is this a real word (lowercase)
 */
export function joinLines(printed, known) {
  // Move bracketed turnovers to the end of the following line.
  const lines = printed.map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/\s*[|il1]?\[\s*([^[\]]*?)\s*[|\]]?\s*$/);
    if (!m || !m[1] || !/[A-Za-z]/.test(m[1])) continue;
    lines[i] = lines[i].slice(0, m.index).trim();
    if (i + 1 < lines.length) lines[i + 1] = attach(lines[i + 1], m[1], known);
    else lines[i] = attach(lines[i], m[1], known);
  }
  // A turnover whose "[" the OCR lost: "…shall lie ply." above "…shall be thy sup-": the stray tail
  // finishes the broken word.
  for (let i = 1; i < lines.length; i++) {
    const stem = lines[i].match(/([A-Za-z]+)-$/);
    if (!stem || (i + 1 < lines.length && /^[a-z]/.test(lines[i + 1]))) continue;
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= lines.length) continue;
      const tail = lines[j].match(/\s([a-z]+)([,;:.!?]*)$/);
      if (tail && known((stem[1] + tail[1]).toLowerCase()) && !known(tail[1])) {
        lines[j] = lines[j].slice(0, tail.index).trim();
        lines[i] = lines[i].slice(0, -1) + tail[1] + tail[2];
        break;
      }
    }
  }
  const out = [];
  for (let l of lines) {
    // After a word broken at a line end, what follows finishes it ("trust-" / "ing Him"): keep its start.
    const scrubbed = scrub(cleanLine(l), known, !/-$/.test(out[out.length - 1] ?? ""));
    l = scrubbed.line;
    if (!l) continue;
    // A stray lone fragment ("fant") the noise filter let through.
    if (!/\s/.test(l) && /^[a-z]+$/.test(l) && !known(l)) continue;
    const prev = out[out.length - 1];
    // "Lord," alone under "How firm a foundation, ye Saints of the": a line's last word set below it.
    const shortTail = prev && !/[,;:.!?—–\-'’”"]$/.test(prev) && l.split(/\s+/).length <= 2 && /[,;:.!?]$/.test(l);
    const continues = out.length && (/-$/.test(prev) || (!scrubbed.fresh && (/^[a-z]/.test(l) || /^[,;:.!?)]/.test(l) || shortTail)));
    if (continues) out[out.length - 1] = attach(out[out.length - 1], l, known);
    else out.push(l);
  }
  return out;
}

/** Join `tail` to the end of `head`, merging a hyphenated word break when the whole word is known. */
function attach(head, tail, known) {
  const hm = head.match(/([A-Za-z]+)\s?-$/);
  if (hm) {
    const tm = tail.match(/^([A-Za-z]+)/);
    if (tm) {
      const joined = (hm[1] + tm[1]).toLowerCase();
      // "re-" + "turning" -> "returning"; "un-" + "touched" -> "untouched"; "latter-" + "day" stays hyphenated.
      if (known(joined) || !(known(hm[1].toLowerCase()) && known(tm[1].toLowerCase())))
        return head.replace(/\s?-$/, "") + tail;
      return head.replace(/\s-$/, "-") + tail;
    }
  }
  return `${head} ${tail}`.replace(/\s+/g, " ");
}

// Short words that may open a line of verse ("O Lord", "Lo, the mighty God").
const OPENERS = new Set(["a", "i", "o", "oh", "lo", "ah", "ye", "we", "he", "my", "no", "so", "to", "be", "in", "on", "as", "at", "by", "if", "is", "it", "go", "up", "us", "an", "do", "me", "the", "and", "for", "but", "how", "who", "his", "her", "our", "all", "let", "now", "yet", "nor", "not", "thy", "thou", "may", "see", "far", "one", "why", "are", "was", "has", "had", "too", "see", "sin", "joy", "god", "lord"]);

/** An OCR speck rather than a word: digits, marks, or a short string the build doesn't know. */
function isSpeck(tok, known) {
  if (!/[A-Za-z]/.test(tok)) return true; // "4", "©", "2°", "3;", "/"
  const w = tok.replace(/[^A-Za-z'’]/g, "");
  if (/^[b-hj-np-zB-HJ-NP-Z]$/.test(w)) return true; // a lone letter other than a, I, O
  if (/\d/.test(tok) && w.length <= 2) return true; // "a5", "8's"
  if (w.length > 3 || /[’']/.test(w)) return false;
  const lw = w.toLowerCase();
  if (OPENERS.has(lw) || lw === "etc") return false;
  if (/^[a-z]+[A-Z]/.test(w)) return true; // "oO", "dD", "eS": case flips mid-word
  return !known(lw);
}

/**
 * Specks the noise filter let through, at the ends of a line: a misread stanza number before its
 * first word ("oO We all partake", "4 - The hungry bird", "6) He lives"), a run of specks after its
 * last ("…from afar, eta", "…above. ol ee"), or a whole line of them ("OM ON hs ee te").
 * `fresh` says a speck stood where a stanza number goes: the line opens a new line of verse.
 * @returns {{ line: string, fresh: boolean }}
 */
export function scrub(line, known, lead = true) {
  let toks = line.split(/\s+/).filter(Boolean);
  if (!toks.length) return { line: "", fresh: false };
  const words = toks.filter((t) => /[A-Za-z]{2,}/.test(t));
  const real = words.filter((t) => !isSpeck(t, known));
  if (words.length >= 2 && real.length * 2 < words.length && real.join("").length < 12) return { line: "", fresh: false };
  // Leading specks before a capitalized word.
  let fresh = false;
  let k = 0;
  // A capitalized token is kept ("Pak. Pratt" is a garbled author), and a lone capital before a word in
  // capitals is the hymn's drop initial ("G RACE!", "M AN of sorrows").
  const strip = (t, next) =>
    isSpeck(t, known) && (!/^[A-Z]/.test(t) || (/^[A-Z]$/.test(t.replace(/[^A-Za-z]/g, "")) && !/^[A-Z]{2,}/.test(next)));
  while (lead && k < toks.length - 1 && k < 3 && strip(toks[k], toks[k + 1])) k++;
  // Before a word in capitals the specks are what is left of a drop initial ("111\" AN of sorrows"):
  // the opening is mended later against the hymnal's index.
  if (k > 0 && /^["'‘“(]?[A-Z]/.test(toks[k]) && !/^["'‘“(]?[A-Z]{2,}/.test(toks[k])) {
    toks = toks.slice(k);
    fresh = true;
  }
  // Trailing specks after a word that ends a phrase, or a run of three or more.
  let e = toks.length;
  while (e > 1 && isSpeck(toks[e - 1], known)) e--;
  if (e < toks.length && (/[.,;:!?'’”"]$/.test(toks[e - 1]) || toks.length - e >= 3 || !/[A-Za-z]/.test(toks.slice(e).join("")))) toks = toks.slice(0, e);
  return { line: toks.join(" ").replace(/\s+([,;:.!?])/g, "$1").trim(), fresh };
}

/** Spacing and the OCR's stray marks at line ends. */
export function cleanLine(l) {
  return l
    .replace(ROMAN_JUNK, "")
    .replace(/\s+[|_~=]+\s*$/, "")
    .replace(/([,;:.!?'’”])\s+[:;|]\s*$/, "$1")
    .replace(/\s+([,;:.!?])/g, "$1")
    .replace(/[|_]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------------------------
// Stanza length from the meter

/**
 * Lines per stanza for a printed meter: "L.M.", "C.M.", "S.M." are four lines and "D" doubles them;
 * "8's & 7's" alternates (four lines), "6 8's" is six lines of eight syllables, "8's, 7's & 4" six
 * lines. Unknown ("P.M.", peculiar meter) -> null.
 */
export function canonicalMeter(meter) {
  if (!meter) return undefined;
  let m = meter.replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
  // "L.M.", "LM.", "Ll. M.", "C..M.", "C€.M.", "0.M.D." (C), "U.M." (C) -> "L.M.", "C.M.", "C.M.D."
  const short = m.match(/^\W?\d?([CLSOU0€])[\Wl]{0,3}M\b\W{0,2}(D\b)?/i);
  if (short && !/^P/i.test(m)) {
    const c = { C: "C", L: "L", S: "S", O: "C", 0: "C", U: "C", "€": "C" }[short[1].toUpperCase()] ?? "C";
    const rest = m.slice(short[0].length).replace(/^[\s.,]+/, "");
    return `${c}.M.${short[2] || /^D\b/.test(rest) ? "D." : ""}`;
  }
  if (/^\W{0,2}[PR]{1,3}\W{0,2}\s?M\b/i.test(m) || /^L\.P\.M/.test(m)) return "P.M.";
  m = m.replace(/(\d)\s?s\b/g, "$1's").replace(/,?\s*$/, "").replace(/[:,]$/, "");
  return /[0-9]/.test(m) ? m.replace(/\.?$/, ".") : undefined;
}

export function meterLines(meter) {
  const m = canonicalMeter(meter);
  if (!m) return null;
  const double = /\bD\b\.?|Double/i.test(m) ? 2 : 1;
  if (/^[CLS]\.M\./.test(m)) return 4 * double;
  if (/^P\.? ?M/i.test(m)) return null;
  // "6 8's", "6-8's": a count before the syllables.
  const counted = m.match(/^([2-6])(?:\s|-)\s?(\d{1,2})[’'‘]?s\b\.?$/);
  if (counted) return Number(counted[1]) * double;
  // "4 6's & 2 8's" (six lines), "2 8's & 6" (8.8.6 twice: six lines).
  const groups = m.match(/^([1-6])\s?-?\s?\d{1,2}[’'‘]?s,?\s?&\s?(?:([1-6])\s?-?\s?\d{1,2}[’'‘]?s|(\d{1,2})[’'‘]?s?)\.?$/);
  if (groups) return (groups[2] ? Number(groups[1]) + Number(groups[2]) : (Number(groups[1]) + 1) * 2) * double;
  // "8's & 7's", "7's", "11's & 12's", "8's, 7's & 4": alternating pairs make four lines; a trailing
  // short line ("& 4") marks a six-line stanza (8.7.8.7.4.7).
  if (/^\d{1,2}[’'‘]?s\b/.test(m)) {
    if (/&\s?\d\.?$/.test(m) && !/[’'‘]s\.?$/.test(m)) return 6 * double;
    return 4 * double;
  }
  return null;
}

/**
 * Joins each stanza's printed lines into lines of verse, then splits a stanza that is a whole number
 * of stanza lengths long (its stanza numbers were lost) into stanzas of that length. The length is
 * the commonest length of the hymn's numbered stanzas, or else the meter's.
 * @param {{ n?: number, cho?: boolean, lines: string[] }[]} stanzas
 * @param {string | undefined} meter
 * @param {(w: string) => boolean} known
 * @param {"lds" | "gh"} [layout]
 * @returns {{ n?: number, cho?: boolean, l: string[] }[]}
 */
export function finishStanzas(stanzas, meter, known, layout = "lds") {
  const joined = stanzas.map((s) => ({ ...s, l: joinLines(s.lines, known) })).filter((s) => s.l.length);
  // "We'll sing and we'll shout, etc.": a cue to sing the refrain, not a line of the verse.
  const isCue = (l) => /\betc\.?\W*$/i.test(l);
  const verseLen = (s) => s.l.filter((l) => !isCue(l)).length;
  const counts = new Map();
  for (const s of joined) if (!s.cho && s.n !== undefined && s.n > 1) counts.set(verseLen(s), (counts.get(verseLen(s)) ?? 0) + 1);
  const common = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const size = common && common >= 3 ? common : meterLines(meter);
  // A refrain printed once, after the first verse: the first stanza runs longer than the others by
  // the refrain's length. Gospel songs nearly always have one; in the other books only when later
  // verses carry an "etc." cue.
  const cued = joined.some((s) => s.l.some(isCue));
  const first = joined[0];
  if (first && !first.cho && common && common >= 3 && (layout === "gh" || cued) && !joined.some((s) => s.cho)) {
    const extra = first.l.length - common;
    if (extra >= 2 && extra <= common * 1.5) {
      joined.splice(0, 1, { ...first, l: first.l.slice(0, common) }, { cho: true, l: first.l.slice(common) });
    }
  }
  const out = [];
  for (const s of joined) {
    if (!s.cho && size && s.l.length >= 2 * size && s.l.length % size === 0) {
      for (let i = 0; i < s.l.length; i += size) out.push({ l: s.l.slice(i, i + size) });
    } else out.push({ ...(s.cho ? { cho: true } : {}), l: s.l });
  }
  // Number the verses in order; refrains are unnumbered.
  let k = 0;
  return out.map((s) => (s.cho ? { cho: true, l: s.l } : { n: ++k, l: s.l }));
}

/**
 * Gospel Hymns print a hymn's first word in capitals ("I NEED Thee", "WHOSOEVER heareth") under a
 * drop cap the OCR may garble ("1HAVE", "7T1IS"). Back to sentence case; a word the scriptures
 * only ever capitalize (a name) keeps its capital.
 * @param {string} line
 * @param {(w: string) => boolean} isName  lowercase word -> written only capitalized in scripture
 */
export function sentenceCase(line, isName) {
  let l = line.replace(/^[^A-Za-z0-9'‘"“]*1(?=[A-Z]{2})/, "I ").replace(/^[^A-Za-z'‘"“]+(?=[A-Z])/, "");
  l = l.replace(/^7T1IS\b|^.?T1?IS\b(?=\s)/, "'Tis");
  // After a one-letter first word ("I NEED", "O CHRIST") the capitals run on into the second.
  let first = !/^["'‘“]?[IO]\s/.test(l);
  return l.replace(/^((?:["'‘“]?[A-Z][A-Z'’]*[,!]?\s+){0,2})/, (head) =>
    head.replace(/[A-Z][A-Z'’]+/g, (w) => {
      const lw = w.toLowerCase();
      const out = first || isName(lw.replace(/['’].*$/, "")) ? w.charAt(0) + lw.slice(1) : lw;
      first = false;
      return out;
    }).replace(/\bI\b/g, "I"),
  ).replace(/^([A-Z][a-z]*)$/, "$1");
}
