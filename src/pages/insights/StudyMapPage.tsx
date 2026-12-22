import { Fragment, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../../lib/auth";
import { loadVerseIndex } from "../../lib/stats";
import { useStudyMap, useStudySettings } from "../../lib/study";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

export default function StudyMapPage() {
  const { user, ready, available, signIn } = useAuth();
  const map = useStudyMap(user?.uid);
  const settings = useStudySettings(user?.uid);
  const index = useAsync(loadVerseIndex, []);
  const [hover, setHover] = useState<string | null>(null);

  if (!available)
    return (
      <InsightHeader title="Your study map">
        <p>Sign-in isn't set up on this copy of Scriptorian.</p>
      </InsightHeader>
    );
  if (!ready || index.loading) return <Loading />;
  if (index.error) return <Problem>The list of books couldn't be loaded. Please reload the page.</Problem>;
  if (!user)
    return (
      <>
        <InsightHeader title="Your study map">
          <p>Sign in and Scriptorian will keep a quiet map of the chapters you read and the words you look up, just for you.</p>
        </InsightHeader>
        <button onClick={signIn} className="rounded-full bg-amber-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-amber-700">
          Sign in
        </button>
      </>
    );
  if (!map || !index.data) return <Loading />;

  const books = index.data.layout.books;
  const totalChapters = books.reduce((s, b) => s + b.c.length, 0);
  const readOf = (v: string, b: string) => map.reading.get(`${v}.${b}`) ?? new Set<number>();
  const readTotal = books.reduce((s, b) => s + readOf(b.v, b.b).size, 0);
  const vols = Object.keys(VOLUME_NAMES).map((v) => {
    const list = books.filter((b) => b.v === v);
    const total = list.reduce((s, b) => s + b.c.length, 0);
    const read = list.reduce((s, b) => s + readOf(b.v, b.b).size, 0);
    return { v, list, total, read };
  });

  return (
    <>
      <InsightHeader title="Your study map">
        <p>Every chapter you've opened in the reader, and the words you've looked up. Only you can see it.</p>
      </InsightHeader>
      {settings && !settings.track && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
          Keeping the map is turned off, so new reading isn't being added. You can turn it back on in <Link to="/settings" className="font-semibold underline">Settings</Link>.
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">Chapters read</div>
          <div className="text-lg font-semibold tabular-nums">
            {readTotal.toLocaleString()} <span className="text-sm font-normal text-stone-500">of {totalChapters.toLocaleString()}</span>
          </div>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">Of all the scriptures</div>
          <div className="text-lg font-semibold tabular-nums">{((100 * readTotal) / totalChapters).toFixed(1)}%</div>
        </div>
        <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
          <div className="text-xs text-stone-500">Words looked up</div>
          <div className="text-lg font-semibold tabular-nums">{map.lookups.length.toLocaleString()}</div>
        </div>
      </div>

      <p className="mb-2 min-h-5 text-sm text-stone-500" aria-live="polite">
        {hover ?? "Each square is a chapter; gold ones you've read. Select one to open it."}
      </p>
      <Exportable
        title="My study map"
        subtitle={`${readTotal.toLocaleString()} of ${totalChapters.toLocaleString()} chapters read`}
        csv={() => ({
          header: ["Volume", "Book", "Chapters read", "Chapters in book", "Which chapters"],
          rows: books.map((b) => {
            const r = [...readOf(b.v, b.b)].sort((x, y) => x - y);
            return [VOLUME_NAMES[b.v], b.t, r.length, b.c.length, r.join(" ")];
          }),
        })}
      >
      <div className="space-y-5">
        {vols.map(({ v, list, total, read }) => (
          <section key={v}>
            <h2 className="mb-1.5 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-stone-500">
              <VolumeSwatch vol={v} /> {VOLUME_NAMES[v]}
              <span className="font-normal normal-case tracking-normal">
                · {read} of {total} {v === "dc" ? "sections" : "chapters"}
              </span>
            </h2>
            <div className="grid grid-cols-[7rem_1fr] items-start gap-x-2 gap-y-1 text-xs sm:grid-cols-[9rem_1fr]">
              {list.map((b) => {
                const read = readOf(b.v, b.b);
                return (
                  <Fragment key={b.b}>
                    <Link to={`/${b.v}/${b.b}`} className="truncate py-0.5 hover:underline">
                      {b.t}
                    </Link>
                    <div className="flex flex-wrap gap-[3px] py-0.5">
                      {b.c.map((_, k) => {
                        const isRead = read.has(k + 1);
                        const label = `${b.t} ${k + 1}${isRead ? " · read" : ""}`;
                        return (
                          <Link
                            key={k}
                            to={`/${b.v}/${b.b}/${k + 1}`}
                            aria-label={label}
                            onMouseEnter={() => setHover(label)}
                            onFocus={() => setHover(label)}
                            className={`block size-2.5 rounded-[2px] ${isRead ? "bg-amber-500 dark:bg-amber-400" : "bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700"}`}
                          />
                        );
                      })}
                    </div>
                  </Fragment>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      </Exportable>
      <section className="mt-8">
        <h2 className="mb-2 text-lg font-semibold">Words you've looked up</h2>
        {map.lookups.length === 0 ? (
          <p className="text-sm text-stone-500">Tap a word while reading to see its 1828 meaning; it will appear here.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {map.lookups.slice(0, 80).map(([w, n]) => (
              <li key={w}>
                <Link to={`/dictionary/${encodeURIComponent(w)}`} className="inline-flex items-baseline gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-sm hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900">
                  {w}
                  {n > 1 && <span className="text-xs tabular-nums text-stone-500">{n}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="mt-8 text-xs text-stone-500">
        To pause or clear your map, go to <Link to="/settings" className="underline">Settings</Link>.
      </p>
      <Connections links={[
          ...(map.lookups.length ? [{ to: `/insights/web?w=${map.lookups.slice(0, 6).map(([w]) => encodeURIComponent(w)).join(",")}`, label: "Your looked-up words as a word web" }] : []),
          { to: "/insights/fingerprints", label: "Book fingerprints" },
        ]} />
    </>
  );
}
