/**
 * Saved questions and answers from the study companion, in Firestore under users/{uid}:
 *   asks/{auto id}  { ref, heading, question, answer, paraphrased, thread?, createdAt }
 * `ref` is what was asked about: a chapter ("bofm.alma.32"), a verse ("bofm.alma.32.21"), a word, root or name as
 * the notebook keeps them ("word:faith"), or "all" the scriptures. `thread` is the id of the conversation's first
 * question, missing from those saved before follow-ups were.
 * `paraphrased` lists the quotations (normalized) that weren't word for word in the text, so the
 * history marks them as the panel did. Saved only when settings/ask has `history` on (the default).
 * firestore.rules allows exactly these fields; entries are never changed, only deleted.
 */
import { useEffect, useState } from "react";
import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import type { AskScope } from "./askSources";
import { itemPath, parseItem } from "./notebook";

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
  /** The first question of its conversation. */
  thread: string;
  createdAt: Date | null;
};

/** "bofm.alma.32", "bofm.alma.32.21", "word:faith" or "all". */
export const scopeRef = (s: AskScope) => (s.kind === "all" ? "all" : s.kind === "item" ? s.item : [s.volume, s.book, s.chapter, s.verse].filter((p) => p !== undefined).join("."));

/** What a saved ref was about, to ask more. */
export function scopeOf({ ref, heading }: Pick<SavedAsk, "ref" | "heading">): AskScope {
  if (ref === "all") return { kind: "all", heading };
  if (parseItem(ref)) return { kind: "item", item: ref, heading };
  const [volume, book, chapter, verse] = ref.split(".");
  return { kind: "chapter", volume, book, chapter: Number(chapter), verse: verse ? Number(verse) : undefined, heading };
}

/** The link for a saved ref: "/bofm/alma/32#v21", a word's page, or the companion's own for "all". */
export function refPath(ref: string): string {
  if (ref === "all") return "/ask";
  if (parseItem(ref)) return itemPath(ref);
  const [volume, book, chapter, verse] = ref.split(".");
  return `/${volume}/${book}/${chapter}${verse ? `#v${verse}` : ""}`;
}

/** The heading shown for a saved question: "Alma 32" or "Alma 32:21". */
export const savedTitle = (a: Pick<SavedAsk, "ref" | "heading">) => {
  const verse = parseItem(a.ref) ? undefined : a.ref.split(".")[3];
  return verse ? `${a.heading}:${verse}` : a.heading;
};

/** An id like Firestore's own, made here so a follow-up can name the question before it. */
export function newAskId(): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...crypto.getRandomValues(new Uint8Array(20))].map((b) => letters[b % letters.length]).join("");
}

/** Saves one finished exchange. */
export async function saveAsk(uid: string, id: string, thread: string, scope: AskScope, question: string, answer: string, quotes?: Map<string, boolean>) {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "asks", id), {
    ref: scopeRef(scope),
    heading: scope.heading.slice(0, 200),
    question: question.slice(0, 500),
    answer: answer.slice(0, MAX_ANSWER),
    paraphrased: [...(quotes ?? [])].filter(([, ok]) => !ok).map(([q]) => q.slice(0, 500)).slice(0, 50),
    thread,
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
              thread: String(v.thread ?? d.id),
              createdAt: (v.createdAt as Timestamp | null)?.toDate?.() ?? null,
            };
          }),
        ),
      () => setList([]),
    );
  }, [uid]);
  return list;
}

/** Saved questions as conversations: the most recently added to first, each one's questions in the order they were asked. */
export function conversations(list: SavedAsk[]): SavedAsk[][] {
  const by = new Map<string, SavedAsk[]>();
  for (const a of list) by.set(a.thread, [a, ...(by.get(a.thread) ?? [])]);
  return [...by.values()];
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
