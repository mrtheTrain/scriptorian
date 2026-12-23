// Pure helpers for the headword game (npm run headwords) and for the dictionary build, which reads its answers.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { keyOf, locate, tokens, wordIndex } from "../accuracy/lib.mjs";
import { plainHead } from "../lib/webster-heads.mjs";

export const LIST = "data/headwords/list.json"; // what the build couldn't read, and where it stands on the scans
export const ANSWERS = "data/headwords/answers.json"; // the owner's readings of the printed page

const flat = (key) => key.replace(/-/g, "");
export const oneLine = (s) => s.replace(/\s+/g, " ").trim();

/** Read a JSON file, or what to use when there is none. */
export const readJson = (file, otherwise) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : otherwise);

/** Written beside the file first, so stopping halfway can't damage it. */
export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.part`, JSON.stringify(value, null, 1) + "\n");
  renameSync(`${file}.part`, file);
}

/** The forms of a headword line: "BAT'ENITES, BAT'ENISTS, or BATE'NIANS" has three. */
const forms = (h) => h.split(/\s*,\s*(?:or\s+)?|\s+or\s+/i).filter(Boolean);

/** A typed headword as the dictionary writes it (one with several forms is filed under the first), or null. */
export function readHead(typed) {
  const h = oneLine(String(typed ?? "").replace(/[’‘`´]/g, "'")).replace(/[.,;:\s]+$/, "").toUpperCase().replace(/(?<=[ ,])OR(?= )/g, "or");
  if (!forms(h).length || !forms(h).every((f) => /^[\p{Lu}][\p{Lu}' \-]*$/u.test(f))) return null;
  const key = keyOf(forms(h)[0]);
  return /^[a-z][a-z-]*[a-z]$/.test(key) ? { h, key } : null;
}

/** Is the line above a headword's only its first half ("BONE." over "ACE, n.", "AMORTIZE-" over "MENT, n.")? */
export function isFirstHalf(line, h) {
  const above = forms(oneLine(line).replace(/[.\-]+$/, "")), whole = forms(h).map((f) => plainHead(f));
  if (!above.length || /[a-z]{2,}/.test(line.replace(/\bor\b/g, ""))) return false;
  return above.every((f) => plainHead(f).length > 1 && whole.some((w) => w.startsWith(plainHead(f))));
}

/** What to ask when a headword doesn't belong between its neighbors, or null when it does. */
export function orderDoubt(key, before, after) {
  const k = flat(key);
  const show = (s) => s.toUpperCase();
  if (k < flat(before)) return `${show(key)} would come before ${show(before)}`;
  if (k > flat(after)) return `${show(key)} would come after ${show(after)}`;
  return null;
}

/**
 * The game's answers, kept in one file that the build reads. An answer carries the line it is about, so it
 * still finds its place in the text if the list is drawn up again: { page, line } and one of
 * { h } the headword as printed, { unclear: true } can't tell, { none: true } not a headword.
 */
export function openAnswers(items, file) {
  const answers = readJson(file, {});
  const byId = new Map(items.map((x) => [x.id, x]));
  return {
    answers,
    /** Saves an answer; returns { ask } instead when it needs a second look. */
    save({ id, h, kind, sure }) {
      const item = byId.get(id);
      if (!item) throw new Error("unknown entry");
      const about = { page: item.page, line: item.line };
      if (kind === "clear") delete answers[id];
      else if (kind === "unclear" || kind === "none") answers[id] = { ...about, [kind]: true };
      else {
        const head = readHead(h);
        if (!head) return { ask: "Type the headword with letters only (a ' for the stress mark and a hyphen are fine).", never: true };
        const doubt = orderDoubt(head.key, item.before, item.after);
        if (doubt && sure !== true) return { ask: `${doubt}. The neighbors shown can be wrong too, so if the page prints it so, save it again.` };
        answers[id] = { ...about, h: head.h };
      }
      writeJson(file, Object.fromEntries(items.filter((x) => answers[x.id]).map((x) => [x.id, answers[x.id]]).concat(Object.entries(answers).filter(([k]) => !byId.has(k)))));
      return { answer: answers[id] ?? null };
    },
  };
}

/** Share of the words two lines have in common. */
function alike(a, b) {
  const [x, y] = [tokens(a), tokens(b)];
  const left = [...y];
  const same = x.filter((w) => {
    const i = left.indexOf(w);
    return i >= 0 && left.splice(i, 1);
  }).length;
  return x.length + y.length ? (2 * same) / (x.length + y.length) : 0;
}

/**
 * Where each confirmed headword stands in the text the build reads: the same line of the same page, or, where a
 * page was read again, the one line of it that is nearly the same. `lines` are { page, line }.
 * Returns [index, answer] pairs and the ids whose line is gone.
 */
export function placeAnswers(answers, lines) {
  const byPage = new Map();
  lines.forEach((l, i) => {
    if (byPage.has(l.page)) byPage.get(l.page).push(i);
    else byPage.set(l.page, [i]);
  });
  const placed = [], stale = [], taken = new Set();
  for (const [id, a] of Object.entries(answers)) {
    if (!a.h) continue;
    const here = (byPage.get(a.page) ?? []).filter((i) => !taken.has(i));
    let at = here.find((i) => oneLine(lines[i].line) === a.line);
    if (at === undefined) {
      const near = here.map((i) => [alike(lines[i].line, a.line), i]).filter(([s]) => s >= 0.6).sort((p, q) => q[0] - p[0]);
      if (near.length && near[0][0] > (near[1]?.[0] ?? 0)) at = near[0][1];
    }
    if (at === undefined) stale.push(id);
    else {
      taken.add(at);
      placed.push([at, a]);
    }
  }
  return { placed, stale };
}

/**
 * Where a line stands on its page scan. `words` are the scan's own words with their boxes, { t, box: [left, top,
 * right, bottom] }; `text` is the line with its neighbors (`at` is its index). Returns the box of the line and the
 * one after it, as wide as its column, or null. `sure` is false when the scan reads those lines otherwise and only
 * the text around them agrees.
 */
export function boxOnPage(words, text, at, width) {
  const line = [], context = [];
  text.forEach((l, i) => {
    for (const t of tokens(l)) {
      line.push(i);
      context.push(t);
    }
  });
  const scan = wordIndex(words.map((w) => w.t));
  // Rare words choose the place, then the lines are matched word for word: these two, else a few more around them.
  let hit = null, reach = 0;
  for (; !hit && reach < 4; reach++) {
    const from = line.findIndex((i) => i >= at - reach), to = line.findLastIndex((i) => i <= at + 1 + reach) + 1;
    if (from < 0 || from >= to) continue;
    hit = locate(scan, context, from, to);
    // The lines around can point to another entry like theirs (RIB's Saxon and Dutch to RHYME's): then the entry's
    // own words know better, if there are enough of them.
    const own = context.slice(from, to), alone = (hit?.own ?? 0) < 0.5 && own.length >= 6 ? locate(scan, own, 0, own.length) : null;
    if (alone && alone.own > (hit?.own ?? 0) + 0.1) hit = alone;
  }
  if (!hit) return null;
  const column = (b) => Math.max(0, Math.min(2, Math.floor((3 * (b[0] + b[2])) / 2 / width)));
  const all = hit.positions.map((p) => words[p].box);
  const col = all.map(column).sort()[all.length >> 1];
  const boxes = all.filter((b) => column(b) === col);
  const edge = (k, pick, of) => pick(...of.map((b) => b[k]));
  const [top, bottom] = [edge(1, Math.min, boxes), edge(3, Math.max, boxes)];
  // The headword is the very part that wasn't recognized, so the box is as wide as the lines around it.
  const around = words.map((w) => w.box).filter((b) => column(b) === col && b[2] - b[0] < width / 3 && b[1] > top - 400 && b[3] < bottom + 400);
  return { box: [edge(0, Math.min, around), top, edge(2, Math.max, around), bottom], column: col, sure: reach === 1 && hit.own >= 0.5 };
}
