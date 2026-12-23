import { useCallback, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { BookA, Bookmark, CalendarCheck, ChevronRight, Compass, Lightbulb, Music, NotebookPen, Puzzle, Sprout, type LucideIcon } from "lucide-react";
import { loadBook, loadLibrary, type Library } from "../lib/scriptures";
import { useAuth } from "../lib/auth";
import { dayChapters, planStatus, scopeChapters, scopeTitle, stepLabel, streak, usePlans } from "../lib/plans";
import { useNotebook } from "../lib/notebook";
import { dueItems } from "../lib/practice";
import { usePractice } from "../lib/usePractice";
import { useAsync } from "../lib/useAsync";
import { getLastRead, lastReadPath, greeting, todaysVerse } from "../lib/daily";
import { Loading, Problem } from "../ui";
import { VolumeSummary } from "../components/Summaries";
import ShareVerse from "../components/ShareVerse";
import BookPicker from "../components/BookPicker";
import { useSheetHistory } from "../lib/useSheetHistory";

function TodaysVerse() {
  const [volume, book, chapter, verse] = todaysVerse();
  const { data } = useAsync(() => loadBook(volume, book), [volume, book]);
  const text = data?.chapters[chapter - 1]?.verses[verse - 1];
  if (!data || !text) return <div className="h-40 animate-pulse rounded-3xl bg-amber-100/50 dark:bg-stone-900" />;
  const ref = `${data.title} ${chapter}:${verse}`;
  return (
    <figure className="relative overflow-hidden rounded-3xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-amber-100/60 p-5 shadow-sm sm:p-8 dark:border-amber-900/40 dark:from-stone-900 dark:via-stone-900 dark:to-amber-950/40">
      <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700 sm:mb-3 dark:text-amber-400">Today's verse</p>
      <blockquote className="font-scripture text-lg leading-relaxed text-stone-800 sm:text-2xl sm:leading-relaxed dark:text-stone-100">{text}</blockquote>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="font-display text-lg font-semibold text-stone-700 dark:text-stone-300">{ref}</span>
        <Link
          to={`/${volume}/${book}/${chapter}#v${verse}`}
          className="rounded-full bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-stone-950 dark:hover:bg-amber-400"
        >
          Read it in context
        </Link>
      </figcaption>
      <div className="mt-4">
        <ShareVerse tone="warm" verse={{ text, reference: ref, label: "Today's verse", path: `/${volume}/${book}/${chapter}#v${verse}` }} />
      </div>
    </figure>
  );
}

function Card({ to, title, children, icon: Icon, accent }: { to: string; title: string; children: ReactNode; icon: LucideIcon; accent?: boolean }) {
  return (
    <Link
      to={to}
      className={`group flex items-center gap-3 rounded-2xl border p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:items-start sm:p-4 ${
        accent
          ? "border-amber-300 bg-amber-50/90 hover:border-amber-400 dark:border-amber-800/70 dark:bg-amber-950/40"
          : "border-stone-200 bg-white/80 hover:border-amber-300 dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700"
      }`}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold group-hover:text-amber-800 dark:group-hover:text-amber-300">{title}</span>
        <span className="block text-sm text-stone-600 dark:text-stone-400">{children}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-stone-400 sm:hidden" />
    </Link>
  );
}

/** Today's reading from the reader's first unfinished study plan (signed in). */
function TodaysPlan({ lib }: { lib: Library }) {
  const { user } = useAuth();
  const plans = usePlans(user?.uid);
  const plan = plans?.find((p) => !planStatus(p, scopeChapters(lib, p.scope)).complete);
  if (!plan) return null;
  const chapters = scopeChapters(lib, plan.scope);
  const s = planStatus(plan, chapters);
  const reading = dayChapters(chapters, plan.days, s.next!);
  const days = streak(plan.log);
  return (
    <Card to={`/${reading[0].volume}/${reading[0].book}/${reading[0].chapter}`} title="Today's reading" icon={CalendarCheck} accent>
      {`${stepLabel(reading)} · day ${s.next! + 1} of ${s.total} in ${scopeTitle(lib, plan.scope)}${days > 1 ? ` · ${days} days in a row` : ""}`}
    </Card>
  );
}

/** The reader's notebook (signed in): what is in it, or what it is for. */
function NotebookCard() {
  const { user } = useAuth();
  const notebook = useNotebook(user?.uid);
  if (!user || !notebook) return null;
  const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);
  const has = [...count(notebook.notes.length, "note"), ...count(notebook.connections.length, "connection"), ...count(notebook.highlights.size, "highlight")];
  return (
    <Card to="/notebook" title="Your notebook" icon={NotebookPen} accent>
      {has.length ? `${has.join(", ")}.` : "Notes, highlights and connections you make as you read."}
    </Card>
  );
}

/** Passages and words from /play that are ready to go over again. Shown only then, and never as something owed. */
function PracticeCard() {
  const { items } = usePractice();
  if (!items) return null;
  const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);
  const [passages, words] = [dueItems(items, "verse").length, dueItems(items, "word").length];
  if (!passages && !words) return null;
  return (
    <Card to={!words ? "/play/memorize" : !passages ? "/play/dive" : "/play"} title="Ready to go over again" icon={Sprout} accent>
      {`${[...count(passages, "passage"), ...count(words, "word")].join(" and ")} you've been learning.`}
    </Card>
  );
}

export default function Home() {
  const { data, error, loading } = useAsync(loadLibrary, []);
  const last = getLastRead();
  const [picking, setPicking] = useState<string | null>(null);
  const close = useCallback(() => setPicking(null), []);
  const sheetLink = useSheetHistory(picking !== null, close);
  const deleted = (useLocation().state as { accountDeleted?: boolean } | null)?.accountDeleted;

  return (
    <div className="space-y-8 sm:space-y-10">
      {deleted && (
        <p role="status" className="rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-sm dark:border-stone-800 dark:bg-stone-900/80">
          Your account and everything in it have been deleted. Thank you for studying with Scriptorian.
        </p>
      )}
      <section className="space-y-4 sm:space-y-5 sm:pt-2">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">{greeting()}.</h1>
          <p className="mt-1.5 max-w-xl text-stone-600 sm:mt-2 sm:text-lg dark:text-stone-400">
            Welcome. Take a quiet moment, open the scriptures, and see what you discover today.
          </p>
          <p className="mt-2 max-w-xl text-sm text-stone-600 dark:text-stone-400">
            Scriptorian is a place to read the Standard Works and study their words: tap any word for its 1828 meaning, see a chapter's word cloud, and trace people, phrases and themes across all five volumes.
          </p>
        </div>
        {last && (
          <Card to={lastReadPath(last)} title="Continue reading" icon={Bookmark} accent>
            {`Pick up where you left off in ${last.title}.`}
          </Card>
        )}
        {data && <TodaysPlan lib={data} />}
        <PracticeCard />
        <NotebookCard />
        <TodaysVerse />
      </section>

      {/* Phones: one tile per volume, opening the book picker. */}
      {data && (
        <section className="md:hidden">
          <h2 className="mb-1 font-display text-2xl font-semibold">The Standard Works</h2>
          <p className="mb-3 text-sm text-stone-500">Choose a volume, then a book.</p>
          <ul className="space-y-2">
            {data.volumes.map((vol) => (
              <li key={vol.id}>
                <button
                  onClick={() => setPicking(vol.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white/80 px-4 py-3 text-left shadow-sm hover:border-amber-300 dark:border-stone-800 dark:bg-stone-900/80"
                >
                  <span aria-hidden className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: `var(--vol-${vol.id})` }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg font-semibold">{vol.title}</span>
                    <span className="block text-sm text-stone-500">{vol.books.length > 1 ? `${vol.books.length} books` : `${vol.books[0].chapters} sections`}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-stone-400" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-3 sm:grid-cols-2">
        <Card to="/explore" title="Explore" icon={Compass}>
          Word clouds and word counts for any book or chapter.
        </Card>
        <Card to="/insights" title="Insights" icon={Lightbulb}>
          Patterns across the scriptures: people, phrases, themes.
        </Card>
        <Card to="/dictionary" title="1828 Dictionary" icon={BookA}>
          What words meant in Joseph Smith's day.
        </Card>
        <Card to="/hymns" title="Hymns" icon={Music}>
          Old hymns beside the verses they quote or draw on.
        </Card>
        <Card to="/play" title="Play" icon={Puzzle}>
          Learn a verse by heart, or guess what an old word meant.
        </Card>
        <p className="text-sm text-stone-600 sm:self-center sm:px-2 dark:text-stone-400">
          A few places to start:{" "}
          {[
            ["/insights/money", "Money in scripture"],
            ["/names", "People & places"],
            ["/insights/timeline", "Book of Mormon timeline"],
          ].map(([to, label], i) => (
            <span key={to}>
              {i > 0 && " · "}
              <Link to={to} className="font-semibold text-amber-800 underline-offset-2 hover:underline dark:text-amber-300">
                {label}
              </Link>
            </span>
          ))}
        </p>
      </section>

      <section className="max-md:hidden">
        <h2 className="mb-1 font-display text-2xl font-semibold">The Standard Works</h2>
        <p className="mb-5 text-sm text-stone-500">Choose a book to begin reading.</p>
        {loading && <Loading />}
        {error && (
          <Problem>
            <p className="font-medium">The scripture text isn't built yet.</p>
            <p className="mt-1 text-sm">
              Run <code>npm run data:fetch</code> and then <code>npm run data:build</code>, and reload.
            </p>
          </Problem>
        )}
        <div className="space-y-8">
          {data?.volumes.map((vol) => (
            <div key={vol.id}>
              <h3 className="mb-3 flex items-center gap-2.5 font-display text-xl font-semibold">
                <span aria-hidden className="inline-block h-5 w-1.5 rounded-full" style={{ background: `var(--vol-${vol.id})` }} />
                {vol.title}
                <span className="font-sans text-sm font-normal text-stone-500">
                  {vol.books.length > 1 ? `${vol.books.length} books` : `${vol.books[0].chapters} sections`}
                </span>
              </h3>
              <VolumeSummary volume={vol.id} title={vol.title} />
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {vol.books.map((b) => (
                  <li key={b.id}>
                    <Link
                      to={b.chapters === 1 ? `/${vol.id}/${b.id}/1` : `/${vol.id}/${b.id}`}
                      className="block rounded-xl border border-stone-200 bg-white/80 px-3.5 py-2.5 text-sm font-medium shadow-[0_1px_0_rgb(0_0_0/0.02)] transition hover:border-amber-300 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700 dark:hover:bg-stone-800"
                    >
                      {b.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      {picking && <BookPicker volume={picking} onClose={close} onClickCapture={sheetLink} />}
    </div>
  );
}
