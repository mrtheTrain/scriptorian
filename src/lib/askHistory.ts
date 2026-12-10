/**
 * Saved questions and answers from the study companion, in Firestore under users/{uid}:
 *   asks/{auto id}  { ref, heading, question, answer, paraphrased, createdAt }
 * `ref` is what was asked about: a chapter ("bofm.alma.32") or a verse ("bofm.alma.32.21").
 * `paraphrased` lists the quotations (normalized) that weren't word for word in the text, so the
 * history marks them as the panel did. Saved only when settings/ask has `history` on (the default).
 * firestore.rules allows exactly these fields; entries are never changed, only deleted.
 */
import { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import type { AskScope } from "./ask";

/** Keep in step with firestore.rules. */
export const MAX_ANSWER = 20000;
/** How many saved questions the history page shows. */
export const HISTORY_SHOWN = 500;

export type SavedAsk = {
  id: string;
  ref: string;
  heading: string;
  question: string;
  answer: string;
  paraphrased: string[];
  createdAt: Date | null;
};

/** "bofm.alma.32" or "bofm.alma.32.21". */
export const scopeRef = (s: Pick<AskScope, "volume" | "book" | "chapter" | "verse">) => [s.volume, s.book, s.chapter, s.verse].filter((p) => p !== undefined).join(".");

/** The reader's link for a saved ref: "/bofm/alma/32#v21". */
export function refPath(ref: string): string {
  const [volume, book, chapter, verse] = ref.split(".");
  return `/${volume}/${book}/${chapter}${verse ? `#v${verse}` : ""}`;
}

/** The heading shown for a saved question: "Alma 32" or "Alma 32:21". */
export const savedTitle = (a: Pick<SavedAsk, "ref" | "heading">) => {
  const verse = a.ref.split(".")[3];
  return verse ? `${a.heading}:${verse}` : a.heading;
};

/** Saves one finished exchange. */
export async function saveAsk(uid: string, scope: AskScope, question: string, answer: string, quotes?: Map<string, boolean>) {
  if (!db) return;
  await addDoc(collection(db, "users", uid, "asks"), {
    ref: scopeRef(scope),
    heading: scope.heading.slice(0, 200),
    question: question.slice(0, 500),
    answer: answer.slice(0, MAX_ANSWER),
    paraphrased: [...(quotes ?? [])].filter(([, ok]) => !ok).map(([q]) => q.slice(0, 500)).slice(0, 50),
    createdAt: serverTimestamp(),
  });
}

/** The saved questions, newest first, live. */
export function useAskHistory(uid: string | undefined): SavedAsk[] | null {
  const [list, setList] = useState<SavedAsk[] | null>(null);
  useEffect(() => {
    setList(null);
    if (!db || !uid) return;
    return onSnapshot(
      query(collection(db, "users", uid, "asks"), orderBy("createdAt", "desc"), limit(HISTORY_SHOWN)),
      (snap) =>
        setList(
          snap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              ref: String(v.ref ?? ""),
              heading: String(v.heading ?? ""),
              question: String(v.question ?? ""),
              answer: String(v.answer ?? ""),
              paraphrased: Array.isArray(v.paraphrased) ? v.paraphrased.map(String) : [],
              createdAt: (v.createdAt as Timestamp | null)?.toDate?.() ?? null,
            };
          }),
        ),
      () => setList([]),
    );
  }, [uid]);
  return list;
}

export async function deleteAsk(uid: string, id: string) {
  if (!db) return;
  await deleteDoc(doc(db, "users", uid, "asks", id));
}

/** Deletes every saved question. */
export async function clearAskHistory(uid: string) {
  const store = db;
  if (!store) return;
  const snap = await getDocs(collection(store, "users", uid, "asks"));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(store);
    for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
    await batch.commit();
  }
}
