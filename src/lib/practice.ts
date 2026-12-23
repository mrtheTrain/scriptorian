/**
 * What the reader is learning at /play, and when each thing comes back: passages (Memorize) and old words
 * (Dictionary Dive). A thing is named like a notebook item, "verse:bofm.alma.32.21-23" or "word:conversation".
 *
 * Signed out, it is kept in this browser. Signed in, in the account at users/{uid}/practice/{item} as
 * { step, due, last, updatedAt } (firestore.rules allows exactly these); what was learned before signing in moves
 * there, and leaves this browser only once the server has it. As with the notebook, never wait for a write.
 */
import { useCallback, useSyncExternalStore } from "react";
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { parseItem } from "./notebook";
import { today } from "./plans";

/** `step`: how far along it is (an index into GAPS); `due`, `last`: local dates, YYYY-MM-DD. */
export type Progress = { step: number; due: string; last: string };
export type Practice = Record<string, Progress>;
export type How = "yes" | "almost" | "no";

// ---- When things come back ----

/** Days until the next review at each step. Each review that goes well moves one step on. */
export const GAPS = [1, 3, 7, 14, 30, 60, 120];

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/**
 * Where something stands after a review. `first` is the step it starts from when it goes well the first time.
 * Going over it early is always welcome, but only a review that was due moves it on: remembering something the
 * same afternoon says little about next week.
 */
export function review(before: Progress | undefined, how: How, now = today(), first = 0): Progress {
  const at = (step: number, days = GAPS[step]) => ({ step, due: addDays(now, days), last: now });
  if (how === "no") return at(0);
  if (how === "almost") return at(before?.step ?? 0, 1);
  if (!before) return at(first);
  if (before.due > now) return { ...before, last: now };
  return at(Math.min(before.step + 1, GAPS.length - 1));
}

/** Everything of one kind that is ready to look at again, the longest waiting first. */
export const dueItems = (items: Practice, kind: "verse" | "word", now = today()) =>
  Object.keys(items)
    .filter((i) => i.startsWith(`${kind}:`) && items[i].due <= now)
    .sort((a, b) => items[a].due.localeCompare(items[b].due) || a.localeCompare(b));

/** How far along something is, in the words of Alma 32: a seed that is planted, sprouts, grows, takes root and bears fruit. */
export const GROWTH = ["Planted", "Sprouting", "Growing", "Growing", "Taking root", "Taking root", "Bearing fruit"];

/** "today", "tomorrow", "in 3 days", "on March 4". */
export function whenDue(due: string, now = today()): string {
  const days = daysBetween(now, due);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  return `on ${new Date(`${due}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}`;
}

// ---- Keeping it ----

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Only what is well formed: this browser's copy could be anything, and one bad entry mustn't break the page. */
export function readPractice(value: unknown): Practice {
  const out: Practice = {};
  if (!value || typeof value !== "object") return out;
  for (const [item, p] of Object.entries(value as Record<string, Partial<Progress> | null>)) {
    const kind = parseItem(item)?.kind;
    if ((kind !== "verse" && kind !== "word") || !p) continue;
    if (!Number.isInteger(p.step) || p.step! < 0 || p.step! >= GAPS.length || !DATE.test(p.due ?? "") || !DATE.test(p.last ?? "")) continue;
    out[item] = { step: p.step!, due: p.due!, last: p.last! };
  }
  return out;
}
/** Whether `a` is the one to keep of two records of the same thing: the later review, or the one further along. */
const newer = (a: Progress, b: Progress | undefined) => !b || a.last > b.last || (a.last === b.last && a.step > b.step);
export function merge(a: Practice, b: Practice): Practice {
  const out = { ...a };
  for (const [item, p] of Object.entries(b)) if (newer(p, out[item])) out[item] = p;
  return out;
}

const KEY = "scriptorian.practice";
let here: Practice | null = null;
function local(): Practice {
  if (!here) {
    try {
      here = readPractice(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    } catch {
      here = {};
    }
  }
  return here;
}
function setLocal(next: Practice) {
  here = next;
  try {
    if (Object.keys(next).length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing: it lasts as long as the page.
  }
  changed();
}

const listeners = new Set<() => void>();
/** The signed-in reader's account: one listener however many places show it. */
type Live = { uid: string; account: Practice | null; view: Practice | null; failed: boolean; moving: boolean; stop: () => void };
let live: Live | null = null;
let resting: ReturnType<typeof setTimeout> | undefined;

function changed() {
  if (live) live.view = live.account && merge(live.account, local());
  listeners.forEach((f) => f());
}

// Another tab kept something in this browser: read it again, so that neither tab writes over the other's.
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY && e.key !== null) return;
    here = null;
    changed();
  });

const record = (p: Progress) => ({ step: p.step, due: p.due, last: p.last, updatedAt: serverTimestamp() });

/** Moves what was learned before signing in to the account. It leaves this browser when the server has it. */
async function moveIn(mine: Live) {
  const items = { ...local() };
  const names = Object.keys(items);
  if (!db || mine.moving || !names.length) return;
  mine.moving = true;
  const account = mine.account ?? {};
  const store = db;
  try {
    for (let i = 0; i < names.length; i += 400) {
      const batch = writeBatch(store);
      for (const n of names.slice(i, i + 400)) if (newer(items[n], account[n])) batch.set(doc(store, "users", mine.uid, "practice", n), record(items[n]));
      await batch.commit();
    }
    // Anything gone over again in the meantime stays until the next time.
    if (live === mine) setLocal(Object.fromEntries(Object.entries(local()).filter(([n, p]) => items[n] !== p)));
  } catch {
    // Still here, and moved the next time.
  }
}

function start(uid: string) {
  const store = db;
  if (!store) return;
  const mine: Live = { uid, account: null, view: null, failed: false, moving: false, stop: () => {} };
  live = mine;
  mine.stop = onSnapshot(
    collection(store, "users", uid, "practice"),
    { includeMetadataChanges: true },
    (snap) => {
      if (live !== mine) return;
      mine.account = readPractice(Object.fromEntries(snap.docs.map((d) => [d.id, d.data()])));
      changed();
      if (!snap.metadata.fromCache) void moveIn(mine);
    },
    () => {
      // The account can't be reached: carry on in this browser, and move it another time.
      if (live !== mine) return;
      mine.failed = true;
      mine.account = {};
      changed();
    },
  );
}
function stop() {
  live?.stop();
  live = null;
}
/** Signing out leaves nothing of the reader's behind. */
export function forgetPractice() {
  clearTimeout(resting);
  stop();
  setLocal({});
}

const current = (uid: string | undefined) => (uid && db ? (live?.uid === uid ? live.view : null) : local());
const inAccount = (uid: string | undefined): uid is string => Boolean(uid && db && !(live?.uid === uid && live.failed));

/** Notes how a review went and says when the thing comes back. */
export function keep(uid: string | undefined, item: string, how: How, first?: number): Progress {
  const next = review(current(uid)?.[item], how, today(), first);
  if (inAccount(uid)) void setDoc(doc(db!, "users", uid, "practice", item), record(next)).catch(() => {});
  else setLocal({ ...local(), [item]: next });
  return next;
}
export function letGo(uid: string | undefined, items: string[]) {
  const gone = new Set(items);
  if (items.some((i) => i in local())) setLocal(Object.fromEntries(Object.entries(local()).filter(([i]) => !gone.has(i))));
  if (inAccount(uid)) for (const i of items) void deleteDoc(doc(db!, "users", uid, "practice", i)).catch(() => {});
}

/** What this reader is learning, live: null until it has been read. Pages use `usePractice` (usePractice.ts). */
export function usePracticeOf(uid: string | undefined): Practice | null {
  const subscribe = useCallback(
    (f: () => void) => {
      listeners.add(f);
      if (uid && db) {
        clearTimeout(resting);
        if (live?.uid !== uid) {
          stop();
          start(uid);
        }
      }
      return () => {
        listeners.delete(f);
        // Turning a page lets go and takes hold again: keep listening for a while rather than read everything twice.
        if (!listeners.size) resting = setTimeout(stop, 30_000);
      };
    },
    [uid],
  );
  return useSyncExternalStore(subscribe, () => current(uid));
}
