// Outvoting one scan's OCR slips with other scans of the same hymns (another copy or edition of the
// book, or another hymnal that prints the hymn). Pure functions, tested in hymns-parse.test.ts.
//
// A hymn's words are found in a voter's text by shared three-word runs, aligned word by word
// (longest common subsequence), and a word the build doesn't know is replaced by the word the voter
// has in its place when that word is known and looks like a misreading of it. Never adds or drops a
// word, except joining a word the OCR split ("i n") or splitting two it ran together ("theLord").

const WORD = /[A-Za-z]+/g;

/** Word tokens of a text, with lowercase forms. */
export function words(text) {
  const out = [];
  for (const m of text.matchAll(WORD)) out.push({ w: m[0], lw: m[0].toLowerCase(), at: m.index });
  return out;
}

/** A voter: its words and an index of its three-word runs. */
export function makeVoter(text) {
  const toks = words(text);
  const tri = new Map();
  for (let i = 0; i + 2 < toks.length; i++) {
    if (toks[i].lw.length < 2 || toks[i + 1].lw.length < 2 || toks[i + 2].lw.length < 2) continue;
    const k = `${toks[i].lw} ${toks[i + 1].lw} ${toks[i + 2].lw}`;
    const list = tri.get(k);
    if (list) {
      if (list.length < 8) list.push(i);
    } else tri.set(k, [i]);
  }
  return { toks, tri };
}

/** Levenshtein distance, capped. */
export function editDistance(a, b, cap = 4) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Where in the voter the hymn's words are: the offset most of its three-word runs agree on. */
function locate(toks, voter) {
  const votes = new Map();
  for (let i = 0; i + 2 < toks.length; i++) {
    const k = `${toks[i].lw} ${toks[i + 1].lw} ${toks[i + 2].lw}`;
    for (const at of voter.tri.get(k) ?? []) {
      const off = Math.round((at - i) / 8); // tolerate a few words' drift
      votes.set(off, (votes.get(off) ?? 0) + 1);
    }
  }
  let best = null;
  for (const [off, c] of votes) if (!best || c > best.c) best = { off, c };
  if (!best || best.c < 3) return null;
  return best.off * 8;
}

/** Pairs of aligned positions (longest common subsequence of lowercase words). */
function align(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i].lw === b[j].lw ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i].lw === b[j].lw) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** Keep the case pattern of the word being replaced ("Kternal" -> "Eternal", "SVnen" -> "When"). */
function withCase(orig, repl) {
  if (/^[A-Z]/.test(orig)) return repl.charAt(0).toUpperCase() + repl.slice(1).toLowerCase();
  return repl.toLowerCase();
}

/**
 * Suggested replacements for one hymn's text from the voters.
 * @param {string} text  the hymn as printed (lines joined with "\n")
 * @param {{ toks: any[], tri: Map<string, number[]> }[]} voters
 * @param {(w: string) => boolean} known  lowercase word -> is it a real word
 * @returns {{ at: number, len: number, to: string }[]}  character spans of `text` to replace
 */
export function suggest(text, voters, known) {
  const toks = words(text);
  const ideas = new Map(); // "at:len" -> Map(replacement -> votes)
  const add = (at, len, to) => {
    const k = `${at}:${len}`;
    const m = ideas.get(k) ?? new Map();
    m.set(to, (m.get(to) ?? 0) + 1);
    ideas.set(k, m);
  };
  for (const voter of voters) {
    const off = locate(toks, voter);
    if (off === null) continue;
    const from = Math.max(0, off - 12);
    const win = voter.toks.slice(from, Math.min(voter.toks.length, off + toks.length + 12));
    const pairs = align(toks, win);
    if (pairs.length < toks.length * 0.5) continue;
    // Gaps between aligned words.
    const bounds = [[-1, -1], ...pairs, [toks.length, win.length]];
    for (let k = 0; k + 1 < bounds.length; k++) {
      const [i0, j0] = bounds[k];
      const [i1, j1] = bounds[k + 1];
      const pa = toks.slice(i0 + 1, i1);
      const vb = win.slice(j0 + 1, j1);
      if (!pa.length || !vb.length || pa.length > 3 || vb.length > 3) continue;
      if (pa.length === vb.length) {
        pa.forEach((p, x) => {
          const v = vb[x];
          if (known(p.lw) || !known(v.lw)) return;
          const d = editDistance(p.lw, v.lw);
          if (d <= Math.max(1, Math.floor(Math.max(p.lw.length, v.lw.length) / 3))) add(p.at, p.w.length, withCase(p.w, v.w));
        });
      } else if (pa.length === 2 && vb.length === 1) {
        // "i n" -> "in", "Sav iour" -> "Saviour": a split word.
        const joined = pa[0].lw + pa[1].lw;
        if (joined === vb[0].lw && known(joined) && (!known(pa[0].lw) || !known(pa[1].lw)))
          add(pa[0].at, pa[1].at + pa[1].w.length - pa[0].at, withCase(pa[0].w, vb[0].w));
      } else if (pa.length === 1 && vb.length === 2) {
        // "theLord" -> "the Lord".
        const p = pa[0];
        if (!known(p.lw) && p.lw === vb[0].lw + vb[1].lw && known(vb[0].lw) && known(vb[1].lw))
          add(p.at, p.w.length, `${p.w.slice(0, vb[0].w.length)} ${p.w.slice(vb[0].w.length)}`);
      }
    }
  }
  const out = [];
  for (const [k, m] of ideas) {
    const [at, len] = k.split(":").map(Number);
    const [to] = [...m].sort((a, b) => b[1] - a[1])[0];
    out.push({ at, len, to });
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Apply suggest()'s replacements (they come sorted from the end). */
export function applySuggestions(text, list) {
  let s = text;
  let limit = Infinity; // spans must not overlap one already applied
  for (const { at, len, to } of list) {
    if (at + len > limit) continue;
    s = s.slice(0, at) + to + s.slice(at + len);
    limit = at;
  }
  return s;
}
