/**
 * The signed-in reader's study map, in Firestore under users/{uid}:
 *   reading/{volume.book}  { chapters: number[], updatedAt }   chapters opened in the reader
 *   lookups/{word}         { count, updatedAt }                words looked up in Webster 1828
 *   settings/study         { track, updatedAt }                whether to keep the map (default on)
 * firestore.rules allows exactly these fields. Clearing deletes the reading and lookup docs.
 */
import { useEffect, useState } from "react";
import { arrayUnion, collection, doc, getDocs, onSnapshot, runTransaction, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

export type StudySettings = { track: boolean };

/** Whether to keep the map, live. Defaults to on. */
export function useStudySettings(uid: string | undefined): StudySettings | null {
  const [settings, setSettings] = useState<StudySettings | null>(null);
  useEffect(() => {
    setSettings(null);
    if (!db || !uid) return;
    return onSnapshot(
      doc(db, "users", uid, "settings", "study"),
      (snap) => setSettings({ track: (snap.data()?.track as boolean | undefined) ?? true }),
      () => setSettings({ track: true }),
    );
  }, [uid]);
  return settings;
}

export async function saveStudySettings(uid: string, settings: StudySettings) {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "settings", "study"), { ...settings, updatedAt: serverTimestamp() });
}

const recorded = new Set<string>();

/** Notes that a chapter was opened (once per chapter per visit). */
export async function recordChapter(uid: string, volume: string, book: string, chapter: number) {
  const key = `${uid}/${volume}.${book}.${chapter}`;
  if (!db || recorded.has(key)) return;
  recorded.add(key);
  await setDoc(doc(db, "users", uid, "reading", `${volume}.${book}`), { chapters: arrayUnion(chapter), updatedAt: serverTimestamp() }, { merge: true }).catch(() => recorded.delete(key));
}

/** Counts a word looked up in the dictionary. */
export async function recordLookup(uid: string, word: string) {
  const store = db;
  const w = word.toLowerCase();
  if (!store || !/^[a-z][a-z'-]{0,30}$/.test(w)) return;
  const ref = doc(store, "users", uid, "lookups", w);
  await runTransaction(store, async (tx) => {
    const count = ((await tx.get(ref)).data()?.count as number | undefined) ?? 0;
    tx.set(ref, { count: count + 1, updatedAt: serverTimestamp() });
  }).catch(() => undefined);
}

export type StudyMap = { reading: Map<string, Set<number>>; lookups: [string, number][] };

/** Everything on the map, live. */
export function useStudyMap(uid: string | undefined): StudyMap | null {
  const [reading, setReading] = useState<Map<string, Set<number>> | null>(null);
  const [lookups, setLookups] = useState<[string, number][] | null>(null);
  useEffect(() => {
    setReading(null);
    setLookups(null);
    if (!db || !uid) return;
    const off1 = onSnapshot(collection(db, "users", uid, "reading"), (snap) => setReading(new Map(snap.docs.map((d) => [d.id, new Set((d.data().chapters as number[]) ?? [])]))), () => setReading(new Map()));
    const off2 = onSnapshot(
      collection(db, "users", uid, "lookups"),
      (snap) => setLookups(snap.docs.map((d) => [d.id, (d.data().count as number) ?? 0] as [string, number]).sort((a, b) => b[1] - a[1])),
      () => setLookups([]),
    );
    return () => {
      off1();
      off2();
    };
  }, [uid]);
  return reading && lookups ? { reading, lookups } : null;
}

/** Deletes the whole map (reading and lookups). */
export async function clearStudyMap(uid: string) {
  const store = db;
  if (!store) return;
  for (const name of ["reading", "lookups"]) {
    const snap = await getDocs(collection(store, "users", uid, name));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(store);
      for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
      await batch.commit();
    }
  }
  for (const k of [...recorded]) if (k.startsWith(`${uid}/`)) recorded.delete(k);
}
