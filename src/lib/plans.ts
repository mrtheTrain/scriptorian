/**
 * Study plans (signed-in): read a volume or a book in a set number of days. A plan is stored at
 * users/{uid}/plans/{id} as { scope, days, start, done, log, updatedAt } (firestore.rules):
 * `done` is the plan days finished, `log` the calendar dates (YYYY-MM-DD, local) a day was finished,
 * for the streak. The schedule itself is computed from the library, never stored.
 */
import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { Library } from "./scriptures";

export type Plan = { id: string; scope: string; days: number; start: string; done: number[]; log: string[] };
export type ChapterStep = { volume: string; book: string; title: string; chapter: number; single: boolean };

export const DAY_CHOICES = [30, 60, 90, 180, 365];
export const MAX_DAYS = 1500;

/** Local calendar date, YYYY-MM-DD. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayNumber = (iso: string) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

/** Every chapter a scope ("bofm" or "bofm/alma") covers, in order. */
export function scopeChapters(lib: Library, scope: string): ChapterStep[] {
  const [v, b] = scope.split("/");
  const vol = lib.volumes.find((x) => x.id === v);
  if (!vol) return [];
  return vol.books
    .filter((x) => !b || x.id === b)
    .flatMap((book) => Array.from({ length: book.chapters }, (_, i) => ({ volume: vol.id, book: book.id, title: book.title, chapter: i + 1, single: book.chapters === 1 })));
}

export function scopeTitle(lib: Library, scope: string): string {
  const [v, b] = scope.split("/");
  const vol = lib.volumes.find((x) => x.id === v);
  return (b ? vol?.books.find((x) => x.id === b)?.title : vol?.title) ?? scope;
}

/** The chapters of plan day `day` (0-based): the scope split into `days` even, contiguous parts. */
export function dayChapters(chapters: ChapterStep[], days: number, day: number): ChapterStep[] {
  const n = Math.min(days, chapters.length);
  if (day < 0 || day >= n) return [];
  return chapters.slice(Math.floor((day * chapters.length) / n), Math.floor(((day + 1) * chapters.length) / n));
}

/** "Alma 30-32", "Enos", "Mosiah 29 – Alma 1". */
export function stepLabel(steps: ChapterStep[]): string {
  if (!steps.length) return "";
  const a = steps[0], z = steps[steps.length - 1];
  const one = (s: ChapterStep) => (s.single ? s.title : `${s.title} ${s.chapter}`);
  if (steps.length === 1) return one(a);
  if (a.book === z.book) return `${a.title} ${a.chapter}–${z.chapter}`;
  return `${one(a)} – ${one(z)}`;
}

/** Where a plan stands today: the next day to read, and how far ahead or behind the calendar it is. */
export function planStatus(plan: Plan, chapters: ChapterStep[], now = today()) {
  const total = Math.min(plan.days, chapters.length);
  const done = new Set(plan.done);
  const next = Array.from({ length: total }, (_, i) => i).find((i) => !done.has(i));
  const due = Math.min(total, Math.max(0, dayNumber(now) - dayNumber(plan.start) + 1));
  return { total, finished: done.size, next, behind: due - done.size, complete: next === undefined };
}

/** Consecutive calendar days with a finished reading, ending today (or yesterday, not yet broken). */
export function streak(log: string[], now = today()): number {
  const days = new Set(log.map(dayNumber));
  let d = dayNumber(now);
  if (!days.has(d)) d--;
  let n = 0;
  while (days.has(d)) (n++, d--);
  return n;
}

export const planId = (scope: string) => scope.replace("/", "-");

export function usePlans(uid: string | undefined): Plan[] | null {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  useEffect(() => {
    if (!uid || !db) return setPlans(null);
    return onSnapshot(
      collection(db, "users", uid, "plans"),
      (snap) => setPlans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Plan, "id">) })).sort((a, b) => b.start.localeCompare(a.start))),
      () => setPlans([]),
    );
  }, [uid]);
  return plans;
}

export async function savePlan(uid: string, plan: Plan) {
  if (!db) return;
  const { id, ...rest } = plan;
  await setDoc(doc(db, "users", uid, "plans", id), { ...rest, updatedAt: serverTimestamp() });
}

/** Marks a plan day finished (or not), logging today's date for the streak. */
export async function markDay(uid: string, plan: Plan, day: number, finished: boolean) {
  const done = finished ? [...new Set([...plan.done, day])].sort((a, b) => a - b) : plan.done.filter((d) => d !== day);
  const t = today();
  const log = finished ? [...new Set([...plan.log, t])].slice(-400) : plan.log;
  await savePlan(uid, { ...plan, done, log });
}

export async function deletePlan(uid: string, id: string) {
  if (db) await deleteDoc(doc(db, "users", uid, "plans", id));
}
