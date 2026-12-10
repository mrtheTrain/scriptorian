/**
 * Per-user state for the study companion, in Firestore under users/{uid}:
 *   settings/ask        { enabled, acknowledged, history, updatedAt }   history: keep questions (askHistory.ts)
 *   usage/{yyyy-mm-dd}  { count, updatedAt }   questions asked that day (local date)
 * firestore.rules allows exactly these fields, and counts that go up by one to DAILY_LIMIT.
 * The daily count is a courtesy limit; the hard limit is the per-user quota on the
 * Firebase AI Logic API in the Google Cloud console.
 */
import { useEffect, useState } from "react";
import { doc, onSnapshot, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";

/** Keep in step with firestore.rules. */
export const DAILY_LIMIT = 20;

export type AskSettings = { enabled: boolean; acknowledged: boolean; history: boolean };
const DEFAULTS: AskSettings = { enabled: true, acknowledged: false, history: true };

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** The signed-in reader's companion settings and questions asked today (live). */
export function useAskAccount(uid: string | undefined) {
  const [settings, setSettings] = useState<AskSettings | null>(null);
  const [used, setUsed] = useState(0);
  // The day's count follows the date past midnight.
  const [day, setDay] = useState(today);
  useEffect(() => {
    const t = setInterval(() => setDay(today()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    setSettings(null);
    setUsed(0);
    if (!db || !uid) return;
    const offSettings = onSnapshot(
      doc(db, "users", uid, "settings", "ask"),
      (snap) => setSettings({ ...DEFAULTS, ...(snap.data() as Partial<AskSettings> | undefined) }),
      () => setSettings(DEFAULTS),
    );
    const offUsage = onSnapshot(
      doc(db, "users", uid, "usage", day),
      (snap) => setUsed((snap.data()?.count as number | undefined) ?? 0),
      () => setUsed(0),
    );
    return () => {
      offSettings();
      offUsage();
    };
  }, [uid, day]);

  return { settings, used, remaining: Math.max(0, DAILY_LIMIT - used) };
}

export async function saveAskSettings(uid: string, settings: AskSettings) {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "settings", "ask"), { ...settings, updatedAt: serverTimestamp() });
}

export class DailyLimitReached extends Error {}

/** Counts one question against today's allowance; throws DailyLimitReached when it's used up. */
export async function countQuestion(uid: string) {
  const store = db;
  if (!store) return;
  const ref = doc(store, "users", uid, "usage", today());
  await runTransaction(store, async (tx) => {
    const count = ((await tx.get(ref)).data()?.count as number | undefined) ?? 0;
    if (count >= DAILY_LIMIT) throw new DailyLimitReached();
    tx.set(ref, { count: count + 1, updatedAt: serverTimestamp() });
  });
}
