/**
 * The conversation with the study companion, while the app is open: one at a time, kept outside the panel that
 * shows it, so following a citation to its verse (which closes the panel, or leaves the page) doesn't lose it and an
 * answer goes on arriving. Finished answers are kept for good in askHistory.ts, unless the reader turned that off.
 */
import { useSyncExternalStore } from "react";
import { askErrorMessage, askQuestion, MAX_QUESTION, tidy, verifyQuotes } from "./ask";
import { countQuestion } from "./askAccount";
import { newAskId, saveAsk, scopeRef, type SavedAsk } from "./askHistory";
import { gather, type AskScope, type Sources } from "./askSources";
import { loadVerseIndex } from "./stats";

export type Exchange = {
  id: string;
  question: string;
  answer: string;
  done: boolean;
  /** The reader stopped it part way. */
  stopped?: boolean;
  error?: string;
  quotes?: Map<string, boolean>;
  /** What it had to go on (not kept with saved questions). */
  sources?: Sources;
};
export type Conversation = { scope: AskScope; exchanges: Exchange[] };

const listeners = new Set<() => void>();
let current: Conversation | null = null;
let asking: AbortController | null = null;
function set(next: Conversation | null) {
  current = next;
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const getConversation = () => current;
export const useConversation = () => useSyncExternalStore(subscribe, getConversation, () => null);

export const sameScope = (a: AskScope, b: AskScope) => scopeRef(a) === scopeRef(b);

/** Asks about `scope`: a follow-up when that is what the conversation is about, else the start of a new one. */
export async function ask(uid: string, scope: AskScope, typed: string, keep: boolean) {
  const question = typed.trim().slice(0, MAX_QUESTION);
  if (!question || asking) return;
  const mine = new AbortController();
  asking = mine;
  const before = current && sameScope(current.scope, scope) ? current.exchanges : [];
  const id = newAskId();
  set({ scope, exchanges: [...before, { id, question, answer: "", done: false }] });
  const update = (patch: Partial<Exchange>) => {
    if (current?.exchanges.some((e) => e.id === id)) set({ ...current, exchanges: current.exchanges.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  };
  try {
    const turns = before.filter((e) => e.answer && !e.error);
    const [index, sources] = await Promise.all([loadVerseIndex(), gather(scope, question, turns)]);
    mine.signal.throwIfAborted();
    update({ sources });
    let counted = false;
    const raw = await askQuestion(
      scope,
      question,
      sources,
      turns,
      (text) => {
        // Counted once an answer begins, so a question the companion couldn't take costs the reader nothing.
        if (!counted) countQuestion(uid).catch(() => {});
        counted = true;
        update({ answer: text });
      },
      mine.signal,
    );
    mine.signal.throwIfAborted();
    const answer = tidy(raw, sources, index);
    const quotes = await verifyQuotes(answer, sources, index);
    update({ answer, done: true, quotes });
    // A failed save never spoils the answer.
    if (keep && !mine.signal.aborted) saveAsk(uid, id, before[0]?.id ?? id, scope, question, answer, quotes).catch((e) => console.warn("Couldn't save the question:", e));
  } catch (e) {
    if (mine.signal.aborted) update({ done: true, stopped: true });
    else {
      console.error("Study companion:", e);
      update({ done: true, error: askErrorMessage(e) });
    }
  } finally {
    if (asking === mine) asking = null;
  }
}

/** Stops the answer that is arriving; what has come so far stays. */
export function stopAsking() {
  asking?.abort();
  asking = null;
}

/** Asks a question that failed or was stopped once more, in its place. */
export function askAgain(uid: string, id: string, keep: boolean) {
  const ex = current?.exchanges.find((e) => e.id === id);
  if (!current || !ex || asking) return;
  set({ ...current, exchanges: current.exchanges.filter((e) => e.id !== id) });
  void ask(uid, current.scope, ex.question, keep);
}

export function startOver() {
  stopAsking();
  set(null);
}

/** Takes up a saved conversation again, its questions oldest first. */
export function takeUp(scope: AskScope, saved: SavedAsk[]) {
  stopAsking();
  set({ scope, exchanges: saved.map((a) => ({ id: a.id, question: a.question, answer: a.answer, done: true, quotes: new Map(a.paraphrased.map((q) => [q, false])) })) });
}
