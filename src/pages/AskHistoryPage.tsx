import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { MessageCircleQuestion, Table, Trash2 } from "lucide-react";
import { useAuth } from "../lib/auth";
import { useAskAccount } from "../lib/askAccount";
import { clearAskHistory, conversations, deleteAsk, HISTORY_SHOWN, refPath, savedTitle, scopeOf, useAskHistory, type SavedAsk } from "../lib/askHistory";
import { takeUp } from "../lib/conversation";
import { loadVerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";
import { downloadCsv, SITE } from "../lib/export";
import { Answer } from "../components/ask/Answer";
import { Loading, PageTitle, Problem } from "../ui";

const dayLabel = (d: Date | null) => (d ? d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }) : "Just now");

/** Every question the reader has asked the study companion, newest first. */
export default function AskHistoryPage() {
  const { available, ready, user, signIn } = useAuth();
  const list = useAskHistory(user?.uid);
  const { settings } = useAskAccount(user?.uid);
  const navigate = useNavigate();
  const index = useAsync(loadVerseIndex, []);
  const [filter, setFilter] = useState("");
  const [clearing, setClearing] = useState<"idle" | "confirm" | "busy" | "failed">("idle");

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return !list || !f ? list : list.filter((a) => `${a.question} ${a.answer} ${savedTitle(a)}`.toLowerCase().includes(f));
  }, [list, filter]);
  const days = useMemo(() => {
    // By the day of the newest question in each conversation.
    const out: { label: string; items: SavedAsk[][] }[] = [];
    for (const talk of conversations(shown ?? [])) {
      const label = dayLabel(talk[talk.length - 1].createdAt);
      if (out[out.length - 1]?.label === label) out[out.length - 1].items.push(talk);
      else out.push({ label, items: [talk] });
    }
    return out;
  }, [shown]);

  if (!available) return <p className="text-stone-600 dark:text-stone-400">Sign-in isn't set up on this copy of Scriptorian.</p>;
  if (!ready) return <Loading />;
  if (!user)
    return (
      <div className="space-y-3">
        <PageTitle>Your questions</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Your questions</h1>
        <p className="text-stone-700 dark:text-stone-300">Sign in, and the questions you ask the study companion are kept here so you can come back to them.</p>
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in
        </button>
      </div>
    );
  if (index.error) return <Problem>The list of books couldn't be loaded. Please reload the page.</Problem>;
  if (!list || !index.data) return <Loading />;

  const saveCsv = () =>
    downloadCsv("Your questions", {
      header: ["Date", "About", "Question", "Answer", "Link"],
      rows: list.map((a) => [a.createdAt?.toISOString().slice(0, 10) ?? "", savedTitle(a), a.question, a.answer, `https://${SITE}${refPath(a.ref)}`]),
    });
  const button = "whitespace-nowrap rounded-full border border-stone-300 px-3 py-1 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800";

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <PageTitle>Your questions</PageTitle>
        <h1 className="font-display text-3xl font-semibold">Your questions</h1>
        <p className="text-stone-700 dark:text-stone-300">
          What you've asked the study companion, with its answers and the verses they rest on. Only you can see these.
        </p>
      </header>

      {settings && !settings.history && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
          Keeping questions is turned off, so new ones aren't being saved. You can turn it back on in{" "}
          <Link to="/settings" className="font-semibold underline">
            Settings
          </Link>
          .
        </p>
      )}

      {list.length === 0 ? (
        <p className="text-stone-600 dark:text-stone-400">
          No questions yet. Open a chapter and choose <strong>Ask</strong>, or{" "}
          <Link to="/ask" className="font-semibold text-amber-700 hover:underline dark:text-amber-400">
            ask about all the scriptures
          </Link>
          .
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search your questions…"
              aria-label="Search your questions"
              className="min-w-0 flex-1 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm focus:border-amber-500 focus:outline-none sm:max-w-xs dark:border-stone-700 dark:bg-stone-900"
            />
            <Link to="/ask?about=all" className={`inline-flex items-center gap-1 ${button}`}>
              <MessageCircleQuestion aria-hidden className="size-4 text-amber-700 dark:text-amber-400" /> Ask something new
            </Link>
            <button onClick={saveCsv} className={button}>
              <Table aria-hidden className="size-4 text-amber-700 dark:text-amber-400" /> Download spreadsheet
            </button>
            {clearing === "confirm" ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                Delete all {list.length} saved questions? This can't be undone.
                <button
                  onClick={async () => {
                    setClearing("busy");
                    try {
                      await clearAskHistory(user.uid);
                      setClearing("idle");
                    } catch {
                      setClearing("failed");
                    }
                  }}
                  className="rounded-full bg-red-700 px-3 py-1 font-semibold text-white hover:bg-red-800"
                >
                  Delete them
                </button>
                <button onClick={() => setClearing("idle")} className="rounded-full px-3 py-1 hover:bg-stone-100 dark:hover:bg-stone-800">
                  Keep them
                </button>
              </span>
            ) : (
              <button onClick={() => setClearing("confirm")} disabled={clearing === "busy"} className={button}>
                {clearing === "busy" ? "Deleting…" : clearing === "failed" ? "Couldn't delete. Try again" : "Delete all"}
              </button>
            )}
          </div>

          {days.length === 0 && <p className="text-stone-600 dark:text-stone-400">Nothing matches “{filter}”.</p>}
          {days.map((day) => (
            <section key={day.label} className="space-y-3">
              <h2 className="font-display text-lg font-semibold text-stone-600 dark:text-stone-400">{day.label}</h2>
              {day.items.map((talk) => (
                <article key={talk[0].id} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
                  <div className="flex items-center justify-between gap-3">
                    <Link to={refPath(talk[0].ref)} className="text-xs font-bold tracking-wide text-amber-700 uppercase hover:underline dark:text-amber-400">
                      {savedTitle(talk[0])}
                    </Link>
                    <button
                      onClick={() => {
                        // All of the conversation, even when a search shows part of it.
                        takeUp(scopeOf(talk[0]), list.filter((a) => a.thread === talk[0].thread).reverse());
                        navigate("/ask");
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-stone-300 px-2.5 py-1 text-xs font-semibold hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
                    >
                      <MessageCircleQuestion aria-hidden className="size-3.5 text-amber-700 dark:text-amber-400" /> Ask more
                    </button>
                  </div>
                  {talk.map((a) => (
                    <section key={a.id} className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-stone-800 dark:text-stone-200">{a.question}</p>
                        <button
                          onClick={() => deleteAsk(user.uid, a.id).catch(() => undefined)}
                          className="-mt-1 grid size-8 shrink-0 place-items-center rounded-md text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                          aria-label={`Delete “${a.question}”`}
                          title="Delete"
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </div>
                      <Answer ex={{ question: a.question, answer: a.answer, done: true, quotes: new Map(a.paraphrased.map((q) => [q, false])) }} index={index.data!} />
                    </section>
                  ))}
                </article>
              ))}
            </section>
          ))}
          {list.length >= HISTORY_SHOWN && <p className="text-sm text-stone-500">Showing your {HISTORY_SHOWN} most recent questions.</p>}
        </>
      )}
    </div>
  );
}
