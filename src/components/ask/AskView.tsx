import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { MessageCircleQuestion, Square } from "lucide-react";
import { citedItems, MAX_QUESTION } from "../../lib/ask";
import { DAILY_LIMIT, saveAskSettings, useAskAccount } from "../../lib/askAccount";
import { nextQuestions, starters } from "../../lib/askNext";
import type { AskScope } from "../../lib/askSources";
import { useAuth } from "../../lib/auth";
import { ask, askAgain, sameScope, startOver, stopAsking, useConversation } from "../../lib/conversation";
import { soon } from "../../lib/firebase";
import { verseItem } from "../../lib/notebook";
import { loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Answer, AnswerActions, LookedAt } from "./Answer";

/** Said once before the first question, and again in Settings. */
export function CompanionNotice() {
  return (
    <>
      <p>
        Answers come from Google's Gemini, working only from what Scriptorian gives it: verses, Webster's 1828 definitions, Hebrew and Greek words, and names. Every
        answer links what it rests on, so you can read it for yourself. Quotations that aren't word for word are marked.
      </p>
      <p>
        The companion runs on Google's free tier, where Google may use questions to improve its products. A follow-up sends the questions and answers before it
        along too. Please don't include personal details. Your notes, highlights and saved connections are never sent.
      </p>
      <p>Your questions and their answers are kept privately in your account, so you can come back to them. You can turn this off in Settings.</p>
    </>
  );
}

const pill = "rounded-full border border-stone-300 px-3 py-1 text-left text-sm hover:border-amber-500 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-amber-900/30";
const strong = "rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50";
const quiet = "font-medium text-amber-700 hover:underline dark:text-amber-400";

/** "Alma 32:21", "“charity”" or "the scriptures". */
export const scopeTitle = (s: AskScope) => (s.kind === "chapter" ? (s.verse ? `${s.heading}:${s.verse}` : s.heading) : s.kind === "item" && s.item.startsWith("word:") ? `“${s.heading}”` : s.heading);
/** What was asked about, as the notebook keeps it; a whole chapter isn't one thing to connect. */
const scopeItem = (s: AskScope) => (s.kind === "item" ? s.item : s.kind === "chapter" && s.verse ? verseItem(s.volume, s.book, s.chapter, s.verse) : null);

/**
 * The companion about `scope`, in a panel or on its own page: ways to begin, or the conversation when that is what it
 * is about. A conversation about something else waits, one tap away; `resume` opens it at once.
 */
export function useAskView({ scope, resume = false, draft = "", onConnect }: { scope: AskScope; resume?: boolean; draft?: string; onConnect: () => void }): { title: string; body: ReactNode; footer?: ReactNode } {
  const { user, signIn } = useAuth();
  const { settings, remaining } = useAskAccount(user?.uid);
  const index = useAsync(loadVerseIndex, []);
  const conversation = useConversation();
  const [question, setQuestion] = useState(draft);
  /** Whether the reader went back to a conversation about something else. */
  const [back, setBack] = useState(resume);
  useEffect(() => {
    setBack(resume);
    setQuestion(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(scope), resume, draft]);

  const mine = conversation !== null && (back || sameScope(conversation.scope, scope)) ? conversation : null;
  const about = mine?.scope ?? scope;
  const title = scopeTitle(about);
  const exchanges = mine?.exchanges ?? [];
  const last = exchanges[exchanges.length - 1];
  const busy = Boolean(conversation?.exchanges.some((e) => !e.done));
  const keep = settings?.history !== false;

  // Keep the newest question at the top while its answer arrives, so it is read from its first line, until the
  // reader scrolls. Coming back to a conversation opens at its newest question too.
  const lastRef = useRef<HTMLElement>(null);
  const shown = useRef<string>(undefined);
  const following = useRef(false);
  const ready = Boolean(settings && index.data);
  useEffect(() => {
    if (!last || !ready) return;
    if (last.id !== shown.current) following.current = exchanges.length > 1;
    shown.current = last.id;
    if (following.current) lastRef.current?.scrollIntoView({ block: "start" });
    if (last.done) following.current = false;
  }, [last, exchanges.length, ready]);
  const letGo = () => (following.current = false);

  const send = (q: string) => {
    if (!user || !q.trim() || busy || remaining === 0) return;
    void ask(user.uid, about, q, keep);
    setQuestion("");
  };

  if (!user)
    return {
      title,
      body: (
        <div className="space-y-3 text-stone-700 dark:text-stone-300">
          <p>Sign in to ask questions about what you're reading. Answers are drawn from the verses, definitions and names themselves, with links to each one.</p>
          <button onClick={signIn} className={strong}>
            Sign in
          </button>
        </div>
      ),
    };
  if (!settings || index.loading) return { title, body: <p className="text-stone-500">Getting ready…</p> };
  if (!index.data) return { title, body: <p className="text-red-700 dark:text-red-400">The companion couldn't load. Please try again.</p> };
  if (!settings.acknowledged)
    return {
      title,
      body: (
        <div className="space-y-3 text-sm text-stone-700 dark:text-stone-300">
          <CompanionNotice />
          <button onClick={() => void soon(saveAskSettings(user.uid, { ...settings, acknowledged: true })).catch(() => {})} className={strong}>
            I understand
          </button>
        </div>
      ),
    };

  const next = last?.done && !last.error ? nextQuestions(about, last.sources, exchanges.map((e) => e.question), citedItems(last.answer)) : [];
  const body = (
    <div className="space-y-5" onWheel={letGo} onTouchMove={letGo} onKeyDown={letGo}>
      {conversation && !mine && (
        <button onClick={() => setBack(true)} className="flex w-full items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-left text-sm hover:border-amber-400 dark:border-amber-900/60 dark:bg-amber-950/30">
          <MessageCircleQuestion aria-hidden className="size-5 shrink-0 text-amber-700 dark:text-amber-400" />
          <span className="min-w-0">
            <span className="block font-semibold">Go back to your conversation</span>
            <span className="block truncate text-stone-600 dark:text-stone-400">
              {scopeTitle(conversation.scope)}: {conversation.exchanges[conversation.exchanges.length - 1]?.question}
            </span>
          </span>
        </button>
      )}
      {exchanges.length === 0 && (
        <div className="space-y-2">
          <p className="text-sm text-stone-600 dark:text-stone-400">Ask anything about {title}. A few ways to begin:</p>
          <div className="flex flex-wrap gap-2">
            {starters(about).map((s) => (
              <button key={s} onClick={() => send(s)} disabled={busy || remaining === 0} className={pill}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {exchanges.map((ex) => (
        <section key={ex.id} ref={ex === last ? lastRef : undefined} aria-label={ex.question} className="scroll-mt-20 space-y-2.5 in-[.sheet]:scroll-mt-1">
          <p className="font-semibold text-stone-800 dark:text-stone-200">{ex.question}</p>
          <Answer ex={ex} index={index.data!} />
          {(ex.error || ex.stopped) && (
            <button onClick={() => askAgain(user.uid, ex.id, keep)} disabled={busy || remaining === 0} className={pill}>
              Try again
            </button>
          )}
          {ex.done && ex.answer && !ex.error && !ex.stopped && (
            <>
              <AnswerActions ex={ex} about={scopeItem(about)} index={index.data!} onConnect={onConnect} />
              {ex.sources && <LookedAt sources={ex.sources} index={index.data!} />}
            </>
          )}
        </section>
      ))}
      {next.length > 0 && (
        <div className="space-y-2 border-t border-stone-100 pt-4 dark:border-stone-800">
          <h3 className="font-sans text-xs font-semibold tracking-wide text-stone-500 uppercase">Go on asking</h3>
          <div className="flex flex-wrap gap-2">
            {next.map((s) => (
              <button key={s} onClick={() => send(s)} disabled={busy || remaining === 0} className={pill}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(question);
  };
  const footer = (
    <form onSubmit={onSubmit} className="space-y-1.5 py-0.5">
      <div className="flex gap-2">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(question);
            }
          }}
          rows={2}
          maxLength={MAX_QUESTION}
          disabled={remaining === 0}
          placeholder={remaining === 0 ? "That's all for today. See you tomorrow." : exchanges.length ? "Ask a follow-up…" : "Ask a question…"}
          aria-label="Your question"
          className="min-w-0 flex-1 resize-none rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950"
        />
        {busy ? (
          <button type="button" onClick={stopAsking} className="inline-flex items-center gap-1.5 self-end rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
            <Square aria-hidden className="size-3 fill-current" /> Stop
          </button>
        ) : (
          <button type="submit" disabled={!question.trim() || remaining === 0} className={`self-end ${strong}`}>
            Ask
          </button>
        )}
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 text-xs text-stone-500">
        <span>
          {remaining} of {DAILY_LIMIT} questions left today
        </span>
        <span className="flex gap-3">
          {exchanges.length > 0 && !busy && (
            <button
              type="button"
              onClick={() => {
                startOver();
                setBack(false);
              }}
              className={quiet}
            >
              Start over
            </button>
          )}
          <Link to="/my-questions" className="hover:underline">
            Your questions
          </Link>
          <Link to="/settings" className="hover:underline">
            Settings
          </Link>
        </span>
      </p>
    </form>
  );
  return { title, body, footer };
}
