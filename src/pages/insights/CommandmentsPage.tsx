import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadCommandments, VOLUME_IDS } from "../../lib/insights";
import { formatRef, loadVerseIndex, refPath } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Pager, Segmented, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const PAGE = 40;

/** Every "thou shalt" and "thou shalt not" (and "ye shall"), with how often each book speaks that way. */
export default function CommandmentsPage() {
  const [params, setParams] = useSearchParams();
  const kind = (params.get("kind") ?? "neg") as "neg" | "pos" | "all";
  const vol = params.get("vol") ?? "";
  const q = params.get("q") ?? "";
  const [page, setPage] = useState(0);
  const data = useAsync(() => Promise.all([loadCommandments(), loadVerseIndex()]), []);
  const set = (patch: Record<string, string>) => {
    setPage(0);
    const next = { kind, vol, q, ...patch };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)), { replace: true });
  };

  const view = useMemo(() => {
    if (!data.data) return null;
    const [c, index] = data.data;
    const needle = q.toLowerCase();
    const shown = c.list.filter(([id, neg, text]) => (kind === "all" || (kind === "neg") === Boolean(neg)) && (!vol || index.ref(id).volume === vol) && (!needle || text.toLowerCase().includes(needle)));
    const books = c.perBook.map((p) => ({ ...p, book: index.layout.books[p.i] })).filter((p) => p.pos + p.neg > 0);
    const top = [...books].sort((a, b) => (10000 * (b.pos + b.neg)) / b.book.words - (10000 * (a.pos + a.neg)) / a.book.words).slice(0, 15);
    return { shown, top, totalNeg: c.list.filter((x) => x[1]).length, totalPos: c.list.filter((x) => !x[1]).length };
  }, [data.data, kind, vol, q]);

  if (data.loading) return <Loading />;
  if (data.error || !view || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const index = data.data[1];
  const max = Math.max(...view.top.map((t) => (10000 * (t.pos + t.neg)) / t.book.words));

  return (
    <>
      <InsightHeader title="Thou shalt…">
        <p>
          Every “thou shalt”, “thou shalt not” and “ye shall” in the scriptures: {view.totalNeg.toLocaleString()} that forbid and {view.totalPos.toLocaleString()} that direct or
          promise. Read each in its verse; some are promises or prophecies rather than commands.
        </p>
      </InsightHeader>

      <div className="mb-6">
      <Exportable title="Thou shalt… the books that speak this way most" note="“Thou shalt” and “thou shalt not” clauses per 10,000 words; the darker part of each bar is “shalt not”." csv={() => ({ header: ["Book", "Shalt not", "Shalt", "Per 10,000 words"], rows: view.top.map((t) => [t.book.t, t.neg, t.pos, Math.round((100000 * (t.pos + t.neg)) / t.book.words) / 10]) })}>
      <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="mb-2 font-semibold">The books that speak this way most</h2>
        <p className="mb-2 text-xs text-stone-500">Per 10,000 words; the darker part of each bar is “shalt not”.</p>
        <ul className="space-y-0.5">
          {view.top.map((t) => {
            const rate = (10000 * (t.pos + t.neg)) / t.book.words;
            return (
              <li key={t.i} className="grid grid-cols-[8rem_1fr_3rem] items-center gap-2 text-sm sm:grid-cols-[11rem_1fr_3rem]">
                <span className="flex items-center gap-1.5 truncate">
                  <VolumeSwatch vol={t.book.v} /> {t.book.t}
                </span>
                <span className="flex h-3 gap-[2px]" style={{ width: `${(100 * rate) / max}%` }} title={`${t.neg} “shalt not”, ${t.pos} “shalt”`}>
                  {t.neg > 0 && <span style={{ flex: t.neg, background: "var(--heat-strong)" }} />}
                  {t.pos > 0 && <span className="rounded-r-[4px]" style={{ flex: t.pos, background: "color-mix(in oklab, var(--heat-strong) 45%, var(--chart-surface))" }} />}
                </span>
                <span className="text-right text-xs tabular-nums text-stone-500">{rate.toFixed(1)}</span>
              </li>
            );
          })}
        </ul>
      </section>

      </Exportable>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          label="Which"
          value={kind}
          onChange={(v) => set({ kind: v })}
          options={[
            ["neg", "Shalt not"],
            ["pos", "Shalt"],
            ["all", "Both"],
          ]}
        />
        <select value={vol} onChange={(e) => set({ vol: e.target.value })} aria-label="Volume" className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900">
          <option value="">All volumes</option>
          {VOLUME_IDS.map((v) => (
            <option key={v} value={v}>
              {VOLUME_NAMES[v]}
            </option>
          ))}
        </select>
        <input
          type="search"
          value={q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Search, e.g. covet, steal, love"
          aria-label="Search"
          className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900"
        />
      </div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-500">{view.shown.length.toLocaleString()} found</p>
        <Exportable
          title="Thou shalt"
          subtitle={[kind === "neg" ? "shalt not" : kind === "pos" ? "shalt" : "", vol && VOLUME_NAMES[vol], q && `“${q}”`].filter(Boolean).join(" · ")}
          image={false}
          csv={() => ({ header: ["Verse", "Kind", "Clause"], rows: view.shown.map(([id, neg, text]) => [formatRef(index.ref(id)), neg ? "shalt not" : "shalt", text]) })}
        />
      </div>
      <ol className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-4 dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
        {view.shown.slice(page * PAGE, page * PAGE + PAGE).map(([id, , text], k) => {
          const r = index.ref(id);
          return (
            <li key={`${id}-${k}`} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
              <span className="font-scripture text-lg">{text.charAt(0).toUpperCase() + text.slice(1)}</span>
              <Link to={refPath(r)} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
                {formatRef(r)}
              </Link>
            </li>
          );
        })}
      </ol>
      <Pager page={page} pages={Math.ceil(view.shown.length / PAGE)} onPage={setPage} />
      <Connections links={[
          ...(view.top[0] ? [{ to: `/insights/phrases?book=${view.top[0].book.v}/${view.top[0].book.b}`, label: `Favorite phrases of ${view.top[0].book.t}` }] : []),
          ...(q ? [{ to: `/insights/web?w=${encodeURIComponent(q.toLowerCase())}`, label: `Word web for “${q}”` }] : []),
          { to: "/insights/questions", label: "Every question asked" },
          { to: "/insights/formulas", label: "Signature phrases" },
        ]} />
    </>
  );
}
