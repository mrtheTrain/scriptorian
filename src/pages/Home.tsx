import { Link } from "react-router";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { getLastRead, greeting, todaysVerse } from "../lib/daily";
import { Loading, Problem } from "../ui";
import { VolumeSummary } from "../components/Summaries";
import ShareVerse from "../components/ShareVerse";

function TodaysVerse() {
  const [volume, book, chapter, verse] = todaysVerse();
  const { data } = useAsync(() => loadBook(volume, book), [volume, book]);
  const text = data?.chapters[chapter - 1]?.verses[verse - 1];
  if (!data || !text) return <div className="h-40 animate-pulse rounded-3xl bg-amber-100/50 dark:bg-stone-900" />;
  const ref = `${data.title} ${chapter}:${verse}`;
  return (
    <figure className="relative overflow-hidden rounded-3xl border border-amber-200/70 bg-gradient-to-br from-amber-50 via-white to-amber-100/60 p-6 shadow-sm sm:p-8 dark:border-amber-900/40 dark:from-stone-900 dark:via-stone-900 dark:to-amber-950/40">
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-400">Today's verse</p>
      <blockquote className="font-scripture text-xl leading-relaxed text-stone-800 sm:text-2xl sm:leading-relaxed dark:text-stone-100">{text}</blockquote>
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

function Card({ to, title, children, icon }: { to: string; title: string; children: string; icon: string }) {
  return (
    <Link
      to={to}
      className="group flex gap-3 rounded-2xl border border-stone-200 bg-white/80 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md dark:border-stone-800 dark:bg-stone-900/80 dark:hover:border-amber-700"
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-xl dark:bg-amber-900/40">
        {icon}
      </span>
      <span>
        <span className="block font-display text-lg font-semibold group-hover:text-amber-800 dark:group-hover:text-amber-300">{title}</span>
        <span className="block text-sm text-stone-600 dark:text-stone-400">{children}</span>
      </span>
    </Link>
  );
}

export default function Home() {
  const { data, error, loading } = useAsync(loadLibrary, []);
  const last = getLastRead();

  return (
    <div className="space-y-10">
      <section className="space-y-5 pt-2">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{greeting()}.</h1>
          <p className="mt-2 max-w-xl text-lg text-stone-600 dark:text-stone-400">
            Welcome. Take a quiet moment, open the scriptures, and see what you discover today.
          </p>
        </div>
        <TodaysVerse />
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {last && (
          <Card to={`/${last.volume}/${last.book}/${last.chapter}`} title="Continue reading" icon="🔖">
            {`Pick up where you left off in ${last.title}.`}
          </Card>
        )}
        <Card to="/explore" title="Explore" icon="✨">
          Word clouds, themes and connections across every book and chapter.
        </Card>
        <Card to="/dictionary" title="1828 Dictionary" icon="📖">
          What words meant in Joseph Smith's day, from Webster's 1828 dictionary.
        </Card>
      </section>

      <section>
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
    </div>
  );
}
