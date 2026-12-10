import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../lib/auth";
import { askErrorMessage, askQuestion, blocks, citeExists, gatherPassages, MAX_QUESTION, normalize, segments, verifyQuotes, type AskScope, type Cite } from "../lib/ask";
import { countQuestion, DailyLimitReached, DAILY_LIMIT, saveAskSettings, useAskAccount } from "../lib/askAccount";
import { saveAsk } from "../lib/askHistory";
import { formatRef, loadVerseIndex, type VerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";

export type Exchange = { id: number; question: string; answer: string; done: boolean; error?: string; quotes?: Map<string, boolean> };

const CHAPTER_STARTERS = ["What is this chapter about?", "Who is speaking here, and to whom?", "Which ideas come back again and again in this chapter?"];
const VERSE_STARTERS = ["What does this verse mean in its setting?", "Where else do the scriptures say something like this?", "What do the key words in this verse mean?"];

/** Said once before the first question, and again in Settings. */
export function CompanionNotice() {
  return (
    <>
      <p>
        Answers come from Google's Gemini, working only from the verses Scriptorian gives it. Every answer links the verses it rests on, so you can read
        them for yourself. Quotations that don't match the text word for word are marked.
      </p>
      <p>
        The companion runs on Google's free tier, where Google may use questions to improve its products. Please don't include personal details. Your notes
        and highlights are never sent.
      </p>
      <p>Your questions and their answers are kept privately in your account, so you can come back to them. You can turn this off in Settings.</p>
    </>
  );
}

function CiteLink({ cite, index }: { cite: Cite; index: VerseIndex }) {
  if (!citeExists(index, cite)) return null;
  const id = index.id(cite.volume, cite.book, cite.chapter, cite.verse);
  const label = formatRef(index.ref(id)) + (cite.end ? `–${cite.end}` : "");
  return (
    <Link
      to={`/${cite.volume}/${cite.book}/${cite.chapter}#v${cite.verse}`}
      className="mx-0.5 inline-block rounded bg-amber-100 px-1.5 text-[0.8em] font-semibold whitespace-nowrap text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/70"
    >
      {label}
    </Link>
  );
}

function Rich({ text, index, quotes }: { text: string; index: VerseIndex; quotes?: Map<string, boolean> }) {
  return (
    <>
      {segments(text).map((s, i) => {
        if ("text" in s) return <span key={i}>{s.text}</span>;
        if ("cites" in s) return s.cites.map((c, j) => <CiteLink key={`${i}.${j}`} cite={c} index={index} />);
        const ok = quotes?.get(normalize(s.quote));
        return ok === false ? (
          <span key={i} className="underline decoration-stone-400 decoration-dotted underline-offset-4" title="Not word for word in the scriptures: read this as a paraphrase">
            {s.quote}
          </span>
        ) : (
          <q key={i} className="font-scripture">
            {s.quote}
          </q>
        );
      })}
    </>
  );
}

export function Answer({ ex, index }: { ex: Exchange; index: VerseIndex }) {
  const parts = blocks(ex.answer);
  return (
    <div className="space-y-2 leading-relaxed">
      {parts.map((b, i) =>
        "p" in b ? (
          <p key={i}>
            <Rich text={b.p} index={index} quotes={ex.quotes} />
          </p>
        ) : (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.list.map((item, j) => (
              <li key={j}>
                <Rich text={item} index={index} quotes={ex.quotes} />
              </li>
            ))}
          </ul>
        ),
      )}
      {!ex.done && !ex.answer && <p className="text-stone-500">Reading the verses…</p>}
      {ex.error && <p className="text-red-700 dark:text-red-400">{ex.error}</p>}
      {ex.done && ex.quotes && [...ex.quotes.values()].includes(false) && (
        <p className="text-xs text-stone-500">Dotted underlines mark words that aren't a word-for-word quotation of the scriptures.</p>
      )}
    </div>
  );
}

/** Ask questions about the open chapter or a verse. Same sheet layout as the other reader panels. */
export default function AskPanel({ scope, onClose }: { scope: AskScope; onClose: () => void }) {
  const { user, signIn } = useAuth();
  const { settings, remaining } = useAskAccount(user?.uid);
  const index = useAsync(loadVerseIndex, []);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);
  const busy = history.some((h) => !h.done);
  const closeRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const title = scope.verse ? `${scope.heading}:${scope.verse}` : scope.heading;

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Block bodies: an effect must return nothing or a cleanup function (scrollIntoView returns a
  // Promise in current browsers, which React would try to call as the cleanup).
  // Each new scope starts a new conversation; answers still streaming from the old one are dropped.
  const conversation = useRef(0);
  const nextId = useRef(0);
  useEffect(() => {
    conversation.current++;
    setHistory([]);
  }, [scope.volume, scope.book, scope.chapter, scope.verse]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [history.length]);

  const ask = async (q: string) => {
    q = q.trim().slice(0, MAX_QUESTION);
    if (!q || !user || busy || !index.data) return;
    const i = nextId.current++;
    const mine = conversation.current;
    const update = (id: number, patch: Partial<Exchange>) => {
      if (conversation.current === mine) setHistory((h) => h.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)));
    };
    setHistory((h) => [...h, { id: i, question: q, answer: "", done: false }]);
    setQuestion("");
    try {
      await countQuestion(user.uid);
      const passages = await gatherPassages(scope, q);
      const answer = await askQuestion(scope, q, passages, (text) => update(i, { answer: text }));
      const quotes = await verifyQuotes(answer, passages, index.data);
      update(i, { answer, done: true, quotes });
      // Kept for the reader's history unless they've turned that off. A failed save never spoils the answer.
      if (settings?.history !== false && answer.trim()) saveAsk(user.uid, scope, q, answer, quotes).catch((e) => console.warn("Couldn't save the question:", e));
    } catch (e) {
      console.error("Study companion:", e);
      update(i, {
        done: true,
        error: e instanceof DailyLimitReached ? `You've asked ${DAILY_LIMIT} questions today, the daily limit. The companion will be ready again tomorrow.` : askErrorMessage(e),
      });
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  let body;
  if (!user) {
    body = (
      <div className="space-y-3 py-3 text-stone-700 dark:text-stone-300">
        <p>Sign in to ask questions about what you're reading. Answers are drawn from the verses themselves, with links to each one.</p>
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in
        </button>
      </div>
    );
  } else if (!settings || index.loading) {
    body = <p className="py-3 text-stone-500">Getting ready…</p>;
  } else if (!settings.acknowledged) {
    body = (
      <div className="space-y-3 py-3 text-sm text-stone-700 dark:text-stone-300">
        <CompanionNotice />
        <button
          onClick={() => saveAskSettings(user.uid, { ...settings, acknowledged: true })}
          className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700"
        >
          I understand
        </button>
      </div>
    );
  } else if (index.data) {
    // D&C has sections, not chapters.
    const starters = scope.verse ? VERSE_STARTERS : scope.volume === "dc" ? CHAPTER_STARTERS.map((s) => s.replace("chapter", "section")) : CHAPTER_STARTERS;
    body = (
      <div className="space-y-5 py-3">
        {history.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-stone-600 dark:text-stone-400">Ask anything about {title}. A few ways to begin:</p>
            <div className="flex flex-wrap gap-2">
              {starters.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  disabled={remaining === 0}
                  className="rounded-full border border-stone-300 px-3 py-1 text-left text-sm hover:border-amber-500 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-amber-900/30"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {history.map((ex) => (
          <section key={ex.id} className="space-y-2">
            <p className="font-semibold text-stone-800 dark:text-stone-200">{ex.question}</p>
            <Answer ex={ex} index={index.data!} />
          </section>
        ))}
        <div ref={endRef} />
      </div>
    );
  } else {
    body = <p className="py-3 text-red-700 dark:text-red-400">The companion couldn't load. Please try again.</p>;
  }

  const ready = user && settings?.acknowledged && index.data;

  return (
    <aside
      role="dialog"
      aria-label={`Ask about ${title}`}
      className="fixed inset-x-0 bottom-0 z-20 flex max-h-[75dvh] flex-col rounded-t-2xl border border-stone-200 bg-white shadow-2xl dark:border-stone-800 dark:bg-stone-900 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:max-h-[calc(100dvh-7rem)] lg:w-[30rem] lg:rounded-2xl"
    >
      <header className="flex items-center justify-between border-b border-stone-200 px-4 py-2.5 dark:border-stone-800">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">Ask about {title}</p>
        <button ref={closeRef} onClick={onClose} className="rounded-md px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="overflow-y-auto px-4" aria-live="polite">
        {body}
      </div>
      {ready && (
        <form onSubmit={onSubmit} className="space-y-1.5 border-t border-stone-200 px-4 py-2.5 dark:border-stone-800">
          <div className="flex gap-2">
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(question);
                }
              }}
              rows={2}
              maxLength={MAX_QUESTION}
              disabled={remaining === 0}
              placeholder={remaining === 0 ? "That's all for today. See you tomorrow." : "Ask a question…"}
              aria-label="Your question"
              className="min-w-0 flex-1 resize-none rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950"
            />
            <button
              type="submit"
              disabled={busy || !question.trim() || remaining === 0}
              className="self-end rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              Ask
            </button>
          </div>
          <p className="flex justify-between text-xs text-stone-500">
            <span>
              {remaining} of {DAILY_LIMIT} questions left today
            </span>
            <span className="flex gap-3">
              <Link to="/my-questions" className="hover:underline">
                Your questions
              </Link>
              <Link to="/settings" className="hover:underline">
                Settings
              </Link>
            </span>
          </p>
        </form>
      )}
    </aside>
  );
}
