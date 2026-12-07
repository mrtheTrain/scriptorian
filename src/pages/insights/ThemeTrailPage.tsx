import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { loadBook } from "../../lib/scriptures";
import { loadLayout } from "../../lib/stats";
import { tokenize } from "../../lib/textstats";
import { THEMES } from "../../lib/themes";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { BookSelect, InsightHeader } from "./InsightsHub";

const SERIES = [
  { color: "var(--vol-ot)", dash: "" },
  { color: "var(--vol-nt)", dash: "7 4" },
  { color: "var(--vol-bofm)", dash: "2 4" },
];
const W = 900, H = 300, PAD = { l: 44, r: 16, t: 14, b: 30 };

/** One or more themes chapter by chapter through a book: where joy rises, where war fills the pages. */
export default function ThemeTrailPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const pick = params.get("book") ?? "bofm/alma";
  const themes = (params.get("t") ?? "war,joy,faith").split(",").filter((t) => THEMES.some((x) => x.id === t)).slice(0, 3);
  const [hover, setHover] = useState<number | null>(null);
  const layout = useAsync(loadLayout, []);
  const book = useAsync(() => loadBook(...(pick.split("/") as [string, string])), [pick]);

  const series = useMemo(() => {
    if (!book.data) return null;
    return themes.map((id) => {
      const words = new Set(THEMES.find((t) => t.id === id)!.words);
      return {
        id,
        label: THEMES.find((t) => t.id === id)!.label,
        values: book.data!.chapters.map((c) => {
          const tokens = c.verses.flatMap((v) => tokenize(v));
          return (1000 * tokens.filter((t) => words.has(t)).length) / Math.max(tokens.length, 1);
        }),
      };
    });
  }, [book.data, themes.join(",")]);

  if (layout.loading) return <Loading />;
  if (layout.error || !layout.data) return <Problem>The book list couldn't be loaded.</Problem>;
  const toggle = (id: string) => {
    const next = themes.includes(id) ? themes.filter((t) => t !== id) : [...themes, id].slice(-3);
    if (next.length) setParams({ book: pick, t: next.join(",") }, { replace: true });
  };
  const n = book.data?.chapters.length ?? 0;
  const max = Math.max(1, ...(series ?? []).flatMap((s) => s.values));
  const x = (i: number) => PAD.l + ((W - PAD.l - PAD.r) * (n > 1 ? i / (n - 1) : 0.5));
  const y = (v: number) => H - PAD.b - ((H - PAD.t - PAD.b) * v) / max;
  const [vol, b] = pick.split("/");
  const label = vol === "dc" ? "Section" : "Chapter";

  return (
    <>
      <InsightHeader title="A theme across a book">
        <p>Follow up to three themes chapter by chapter through a book, measured as uses of each theme's words per 1,000 words. Select a chapter to read it.</p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <BookSelect books={layout.data.books} value={pick} onChange={(v) => setParams({ book: v, t: themes.join(",") }, { replace: true })} label="Book" />
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5 text-sm">
        {THEMES.map((t) => {
          const k = themes.indexOf(t.id);
          return (
            <button
              key={t.id}
              onClick={() => toggle(t.id)}
              aria-pressed={k >= 0}
              title={t.words.join(", ")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${k >= 0 ? "border-stone-500 bg-stone-100 font-semibold dark:bg-stone-800" : "border-stone-200 text-stone-600 hover:border-amber-400 dark:border-stone-700 dark:text-stone-400"}`}
            >
              {k >= 0 && (
                <svg width="18" height="8" aria-hidden>
                  <line x1="1" y1="4" x2="17" y2="4" stroke={SERIES[k].color} strokeWidth="3" strokeDasharray={SERIES[k].dash} strokeLinecap="round" />
                </svg>
              )}
              {t.label}
            </button>
          );
        })}
      </div>
      <p className="mb-2 min-h-5 text-sm text-stone-500" aria-live="polite">
        {hover !== null && series ? `${label} ${hover + 1}: ${series.map((s) => `${s.label} ${s.values[hover].toFixed(1)}`).join(" · ")} per 1,000 words` : `${n} ${label.toLowerCase()}s. Hover the chart for values.`}
      </p>
      {book.loading || !series ? (
        <div className="h-72 animate-pulse rounded-2xl bg-amber-100/40 dark:bg-stone-900" />
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${series.map((s) => s.label).join(", ")} across ${book.data?.title}`}
          className="w-full cursor-crosshair rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const px = ((e.clientX - r.left) / r.width) * W;
            setHover(Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1)))));
          }}
          onMouseLeave={() => setHover(null)}
          onClick={() => hover !== null && navigate(`/${vol}/${b}/${hover + 1}`)}
        >
          {[0, 0.5, 1].map((t) => (
            <g key={t}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(max * t)} y2={y(max * t)} stroke="var(--color-stone-200)" strokeWidth={t === 0 ? 1 : 0.6} />
              <text x={PAD.l - 6} y={y(max * t) + 4} textAnchor="end" className="fill-stone-500 text-[11px]">
                {(max * t).toFixed(t === 0 ? 0 : 1)}
              </text>
            </g>
          ))}
          {Array.from({ length: n }, (_, i) =>
            i === 0 || (i + 1) % (n > 60 ? 20 : n > 20 ? 10 : 5) === 0 ? (
              <text key={i} x={x(i)} y={H - 10} textAnchor="middle" className="fill-stone-500 text-[11px]">
                {i + 1}
              </text>
            ) : null,
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-stone-400)" strokeDasharray="3 3" />}
          {series.map((s, k) => (
            <g key={s.id}>
              <polyline
                points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
                fill="none"
                stroke={SERIES[k].color}
                strokeWidth={2}
                strokeDasharray={SERIES[k].dash}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {hover !== null && <circle cx={x(hover)} cy={y(s.values[hover])} r={4.5} fill={SERIES[k].color} stroke="var(--chart-surface)" strokeWidth={2} />}
            </g>
          ))}
        </svg>
      )}
    </>
  );
}
