import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { loadThemes } from "../../lib/insights";
import { THEMES } from "../../lib/themes";
import { loadLayout } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

/** Series slots (validated categorical order), each with a second cue: its dash pattern. */
const SERIES = [
  { color: "var(--vol-ot)", dash: "" },
  { color: "var(--vol-nt)", dash: "7 4" },
  { color: "var(--vol-bofm)", dash: "2 4" },
];
const SIZE = 420, R = 150, C = SIZE / 2;

export default function ThemesPage() {
  const [params, setParams] = useSearchParams();
  // Three picker slots, kept in place ("bofm/alma,,nt/heb" leaves the middle one empty).
  const picked = (params.get("books") ?? "bofm/alma,bofm/mosiah,nt/heb").split(",").slice(0, 3);
  const data = useAsync(() => Promise.all([loadThemes(), loadLayout()]), []);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [t, layout] = data.data;
    // Each axis runs to the 95th percentile of all books (so one tiny book doesn't flatten the rest).
    const scale = t.themes.map((_, k) => {
      const sorted = t.books.map((b) => b.rates[k]).sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length * 0.95)] || 1;
    });
    const books = t.books.map((b) => ({ ...b, book: layout.books[b.i], key: `${layout.books[b.i].v}/${layout.books[b.i].b}` }));
    const series = picked
      .map((key, slot) => ({ slot, book: picked.indexOf(key) === slot ? books.find((b) => b.key === key) : undefined }))
      .filter((x) => x.book !== undefined)
      .map(({ slot, book }) => ({ ...book!, slot }));
    return { themes: t.themes, scale, books, series };
  }, [data.data, picked.join(",")]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;

  const n = view.themes.length;
  const point = (k: number, t: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * k) / n;
    return [C + R * Math.min(t, 1.15) * Math.cos(a), C + R * Math.min(t, 1.15) * Math.sin(a)];
  };
  const setBook = (slot: number, key: string) => {
    const next = [...picked];
    while (next.length < 3) next.push("");
    next[slot] = key;
    setParams({ books: next.join(",").replace(/,+$/, "") }, { replace: true });
  };
  const groups = Object.keys(VOLUME_NAMES).map((v) => [v, view.books.filter((b) => b.book.v === v)] as const);

  return (
    <>
      <InsightHeader title="Theme profiles">
        <p>Each spoke is a theme, measured by how often a book uses its words per 10,000 words. Choose up to three books to compare their shapes.</p>
      </InsightHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        {[0, 1, 2].map((slot) => (
          <label key={slot} className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white py-1 pl-2 pr-1 text-sm dark:border-stone-800 dark:bg-stone-900">
            <svg width="22" height="10" aria-hidden>
              <line x1="1" y1="5" x2="21" y2="5" stroke={SERIES[slot].color} strokeWidth="3" strokeDasharray={SERIES[slot].dash} strokeLinecap="round" />
            </svg>
            <select value={picked[slot] ?? ""} onChange={(e) => setBook(slot, e.target.value)} aria-label={`Book ${slot + 1}`} className="rounded bg-white py-0.5 text-stone-900 dark:bg-stone-900 dark:text-stone-100">
              <option value="">{slot === 0 ? "Choose a book" : "None"}</option>
              {groups.map(([v, rows]) => (
                <optgroup key={v} label={VOLUME_NAMES[v]}>
                  {rows.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.book.t}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        ))}
      </div>

      <Exportable
        title="Theme profiles"
        subtitle={view.series.map((x) => x.book.t).join(", ")}
        note="Each spoke is a theme: how often the book uses that theme's words, per 10,000 words."
        csv={() => ({ header: ["Theme", "Words counted", ...view.series.map((x) => `${x.book.t} (per 10,000 words)`)], rows: view.themes.map((th, k) => [th.label, THEMES[k].words.join(" "), ...view.series.map((x) => x.rates[k])]) })}
      >
      <div className="grid items-start gap-6 md:grid-cols-[1fr_15rem]">
        <svg viewBox={`-60 -10 ${SIZE + 120} ${SIZE + 20}`} role="img" aria-label={`Theme profile of ${view.series.map((s) => s.book.t).join(", ")}`} className="w-full rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
          {[0.25, 0.5, 0.75, 1].map((t) => (
            <polygon key={t} points={view.themes.map((_, k) => point(k, t).join(",")).join(" ")} fill="none" stroke="var(--color-stone-300)" strokeWidth={t === 1 ? 1 : 0.6} />
          ))}
          {view.themes.map((th, k) => {
            const [x, y] = point(k, 1);
            const [lx, ly] = point(k, 1.2);
            return (
              <g key={th.id}>
                <line x1={C} y1={C} x2={x} y2={y} stroke="var(--color-stone-300)" strokeWidth={0.6} />
                <text x={lx} y={ly} textAnchor={Math.abs(lx - C) < 10 ? "middle" : lx > C ? "start" : "end"} dominantBaseline="middle" className="fill-stone-600 font-sans text-[12px] font-semibold dark:fill-stone-300">
                  {th.label}
                </text>
              </g>
            );
          })}
          {view.series.map((s) => (
            <polygon
              key={s.key}
              points={s.rates.map((r, k) => point(k, r / view.scale[k]).join(",")).join(" ")}
              fill={SERIES[s.slot].color}
              fillOpacity={0.12}
              stroke={SERIES[s.slot].color}
              strokeWidth={2}
              strokeDasharray={SERIES[s.slot].dash}
              strokeLinejoin="round"
            />
          ))}
          {view.series.map((s) =>
            s.rates.map((r, k) => {
              const [x, y] = point(k, r / view.scale[k]);
              return (
                <circle key={`${s.key}-${k}`} cx={x} cy={y} r={4} fill={SERIES[s.slot].color} stroke="var(--chart-surface)" strokeWidth={2}>
                  <title>{`${s.book.t} · ${view.themes[k].label}: ${r} per 10,000 words`}</title>
                </circle>
              );
            }),
          )}
        </svg>

        <div className="text-sm">
          <table className="w-full">
            <thead className="text-left text-xs text-stone-500">
              <tr>
                <th className="py-1 font-medium">Per 10,000 words</th>
                {view.series.map((s) => (
                  <th key={s.key} className="py-1 text-right font-medium" style={{ color: undefined }}>
                    <svg width="16" height="8" aria-hidden className="mr-1 inline">
                      <line x1="1" y1="4" x2="15" y2="4" stroke={SERIES[s.slot].color} strokeWidth="3" strokeDasharray={SERIES[s.slot].dash} />
                    </svg>
                    {s.book.t.length > 9 ? s.book.t.slice(0, 8) + "…" : s.book.t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {view.themes.map((th, k) => (
                <tr key={th.id} className="border-t border-stone-100 dark:border-stone-800">
                  <td className="py-1" title={THEMES[k].words.join(", ")}>
                    {th.label}
                  </td>
                  {view.series.map((s) => (
                    <td key={s.key} className="py-1 text-right">
                      {s.rates[k]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      </Exportable>
      <details className="mt-6 text-sm">
        <summary className="cursor-pointer font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">Which words make up each theme</summary>
        <ul className="mt-2 space-y-1 text-stone-600 dark:text-stone-400">
          {THEMES.map((t) => (
            <li key={t.id}>
              <span className="font-semibold text-stone-800 dark:text-stone-200">{t.label}:</span> {t.words.join(", ")}
            </li>
          ))}
        </ul>
      </details>
      <Connections links={[
          ...(view.series[0] ? [{ to: `/insights/theme-trail?book=${view.series[0].key}`, label: `Themes across ${view.series[0].book.t}, chapter by chapter` }] : []),
          ...(view.series[1] ? [{ to: `/insights/compare?a=${view.series[0].key}&b=${view.series[1].key}`, label: `Compare ${view.series[0].book.t} and ${view.series[1].book.t}` }] : []),
          { to: "/insights/fingerprints", label: "Book fingerprints" },
        ]} />
    </>
  );
}
