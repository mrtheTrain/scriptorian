import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { loadNarrators } from "../../lib/insights";
import { formatRef, loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import VerseList from "../../components/VerseList";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Pager, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const PAGE = 10;

/** "I, Nephi": the voices who name themselves as they write or speak. */
export default function NarratorsPage() {
  const [params, setParams] = useSearchParams();
  const data = useAsync(() => Promise.all([loadNarrators(), loadVerseIndex()]), []);
  const [page, setPage] = useState(0);
  const picked = params.get("v"); // "book:name"

  const view = useMemo(() => {
    if (!data.data) return null;
    const [list, index] = data.data;
    const byVol = new Map<string, { book: number; title: string; voices: typeof list }[]>();
    for (const n of list) {
      const b = index.layout.books[n.book];
      const groups = byVol.get(b.v) ?? [];
      let g = groups.find((x) => x.book === n.book);
      if (!g) groups.push((g = { book: n.book, title: b.t, voices: [] }));
      g.voices.push(n);
      byVol.set(b.v, groups);
    }
    const current = list.find((n) => `${n.book}:${n.name}` === picked) ?? list.find((n) => n.name === "Nephi") ?? list[0];
    return { byVol, current, max: Math.max(...list.map((n) => n.verses.length)) };
  }, [data.data, picked]);

  if (data.loading) return <Loading />;
  if (data.error || !view || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const index = data.data[1];
  const cur = view.current;

  return (
    <>
      <InsightHeader title="Narrators">
        <p>Every place a writer or speaker names himself: “I, Nephi”, “I, Mormon”, “I Paul”, “I John”. Book by book, these are the voices telling the story.</p>
      </InsightHeader>
      <div className="mb-4">
        <Exportable
          title="Narrators"
          image={false}
          csv={() => ({
            header: ["Volume", "Book", "Narrator", "Verses", "Where"],
            rows: data.data![0].map((n) => {
              const b = index.layout.books[n.book];
              return [VOLUME_NAMES[b.v], b.t, `I, ${n.name}`, n.verses.length, n.verses.map((id) => formatRef(index.ref(id))).join("; ")];
            }),
          })}
        />
      </div>
      <div className="mb-6 space-y-4">
        {Object.keys(VOLUME_NAMES)
          .filter((v) => view.byVol.has(v))
          .map((v) => (
            <section key={v}>
              <h2 className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-stone-500">
                <VolumeSwatch vol={v} /> {VOLUME_NAMES[v]}
              </h2>
              <ul className="space-y-1">
                {view.byVol.get(v)!.map((g) => (
                  <li key={g.book} className="grid grid-cols-[7rem_1fr] items-baseline gap-2 text-sm sm:grid-cols-[10rem_1fr]">
                    <span className="truncate text-stone-600 dark:text-stone-400">{g.title}</span>
                    <span className="flex flex-wrap gap-1.5">
                      {g.voices.map((n) => {
                        const key = `${n.book}:${n.name}`;
                        const active = cur && key === `${cur.book}:${cur.name}`;
                        return (
                          <button
                            key={key}
                            onClick={() => {
                              setPage(0);
                              setParams({ v: key }, { replace: true });
                            }}
                            aria-pressed={active}
                            className={`rounded-full border px-2.5 py-0.5 ${active ? "border-amber-500 bg-amber-100 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" : "border-stone-200 hover:border-amber-400 dark:border-stone-700"}`}
                            style={{ fontSize: `${0.8 + 0.35 * Math.sqrt(n.verses.length / view.max)}rem` }}
                          >
                            I, {n.name} <span className="text-xs tabular-nums text-stone-500">{n.verses.length}</span>
                          </button>
                        );
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      {cur && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">
            “I, {cur.name}” in {index.layout.books[cur.book].t} ({cur.verses.length})
          </h2>
          <VerseList index={index} ids={cur.verses.slice(page * PAGE, page * PAGE + PAGE)} highlight={() => [cur.name]} />
          <Pager page={page} pages={Math.ceil(cur.verses.length / PAGE)} onPage={setPage} />
        </section>
      )}
      <Connections links={[
          ...(cur ? [{ to: `/insights/people?vol=${index.layout.books[cur.book].v}&name=${encodeURIComponent(cur.name)}`, label: `${cur.name} among people & places` }] : []),
          ...(cur ? [{ to: `/insights/phrases?book=${index.layout.books[cur.book].v}/${index.layout.books[cur.book].b}`, label: `Favorite phrases of ${index.layout.books[cur.book].t}` }] : []),
          { to: "/insights/timeline", label: "Book of Mormon timeline" },
          { to: "/insights/conversations", label: "Conversations" },
        ]} />
    </>
  );
}
