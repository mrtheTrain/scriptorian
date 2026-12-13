import { useMemo, useState } from "react";
import { Link } from "react-router";
import { loadTimeline, type TimelineEvent } from "../../lib/insights";
import { formatRef, loadVerseIndex, refPath } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const RANGES = {
  all: [0, 1030, "The whole record"],
  judges: [505, 615, "Reign of the judges"],
  christ: [595, 1030, "After the sign of Christ's birth"],
} as const;
type RangeId = keyof typeof RANGES;

const ERA_SOURCE = { lehi: "Lehi leaving Jerusalem", judges: "Reign of the judges", christ: "Sign of Christ's birth" };
const ERA_TEXT = { lehi: "years after Lehi left Jerusalem", judges: "year of the reign of the judges", christ: "year after the sign of Christ's birth" };

const describe = (e: TimelineEvent) => (e[1] === "lehi" ? `${e[2]} ${ERA_TEXT.lehi}` : `${e[2]}${["th", "st", "nd", "rd"][e[2] % 10 > 3 || [11, 12, 13].includes(e[2] % 100) ? 0 : e[2] % 10]} ${ERA_TEXT[e[1]]}`);

export default function TimelinePage() {
  const data = useAsync(() => Promise.all([loadTimeline(), loadVerseIndex()]), []);
  const [range, setRange] = useState<RangeId>("all");
  const [hover, setHover] = useState<TimelineEvent | null>(null);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [t, index] = data.data;
    const rows = new Map<string, { title: string; book: string; events: TimelineEvent[] }>();
    for (const e of t.events) {
      const r = index.ref(e[0]);
      if (!rows.has(r.book)) rows.set(r.book, { title: r.title, book: r.book, events: [] });
      rows.get(r.book)!.events.push(e);
    }
    return { t, index, rows: [...rows.values()] };
  }, [data.data]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;

  const [lo, hi] = RANGES[range];
  const W = 900, LABEL = 110, ROW = 30, top = 30;
  const H = top + view.rows.length * ROW + 30;
  const x = (y: number) => LABEL + ((W - LABEL - 20) * (y - lo)) / (hi - lo);
  const step = hi - lo > 300 ? 100 : 10;
  const ticks: number[] = [];
  for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) ticks.push(y);
  const { index } = view;

  return (
    <>
      <InsightHeader title="Book of Mormon timeline">
        <p>
          Every verse that tells the year, placed on one line: years since Lehi left Jerusalem. The record gives its own conversions: the ninety-first year of the
          judges was six hundred years after Lehi left (3 Nephi 1:1), and the people then counted from the sign of Christ's birth (3 Nephi 2:6–8).
        </p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Range" value={range} onChange={setRange} options={(Object.keys(RANGES) as RangeId[]).map((k) => [k, RANGES[k][2]])} />
      </div>
      <p className="mb-2 min-h-5 text-sm text-stone-500" aria-live="polite">
        {hover ? `${formatRef(index.ref(hover[0]))}: ${describe(hover)}${hover[1] !== "lehi" ? ` (year ${hover[3]} after Lehi left)` : ""}${hover[4] ? ", foretold" : ""}` : "Hover a dot for its verse; select it to read. Select a book name for its people and places."}
      </p>
      <Exportable
        title="Book of Mormon timeline"
        subtitle={RANGES[range][2]}
        note="Each dot is a verse that tells its year, placed in years since Lehi left Jerusalem, using the record's own conversions (3 Nephi 1:1; 2:6-8)."
        csv={() => ({
          header: ["Verse", "Book", "Counted from", "Year in that count", "Years since Lehi left Jerusalem", "Foretold"],
          rows: view.t.events.map((e) => [formatRef(index.ref(e[0])), index.ref(e[0]).title, ERA_SOURCE[e[1]], e[2], e[3], e[4] ? "yes" : ""]),
        })}
      >
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[640px]" role="img" aria-label="Dated verses of the Book of Mormon by book and year">
          {/* era bands: the judges' band labeled at its left, the sign's at its right, so they never collide */}
          {[
            [510, 600, "Reign of the judges", "start"],
            [600, 1020, "Counting from the sign", "end"],
          ].map(([a, b, label, anchor]) => {
            const x1 = Math.max(x(a as number), LABEL), x2 = Math.min(x(b as number), W - 20);
            if (x2 <= x1) return null;
            return (
              <g key={label as string}>
                <rect x={x1} y={top - 6} width={x2 - x1} height={H - top - 18} fill="var(--color-amber-400)" opacity={anchor === "start" ? 0.16 : 0.07} />
                <text x={anchor === "start" ? x1 + 4 : x2 - 4} y={top - 10} textAnchor={anchor as "start" | "end"} className="fill-amber-800 font-sans text-[11px] font-semibold dark:fill-amber-300">
                  {label}
                </text>
              </g>
            );
          })}
          {ticks.map((y) => (
            <g key={y}>
              <line x1={x(y)} y1={top - 6} x2={x(y)} y2={H - 22} stroke="var(--color-stone-200)" />
              <text x={x(y)} y={H - 8} textAnchor="middle" className="fill-stone-500 text-[11px]">
                {y}
              </text>
            </g>
          ))}
          {view.rows.map((r, k) => {
            const cy = top + k * ROW + ROW / 2;
            return (
              <g key={r.book}>
                <Link to={`/insights/people?vol=bofm&book=${r.book}`} aria-label={`People and places in ${r.title}`}>
                  <text x={LABEL - 10} y={cy + 4} textAnchor="end" className="fill-stone-700 font-sans text-[12px] font-semibold hover:fill-amber-700 hover:underline dark:fill-stone-300">
                    {r.title}
                  </text>
                </Link>
                <line x1={LABEL} y1={cy} x2={W - 20} y2={cy} stroke="var(--color-stone-200)" strokeDasharray="2 4" />
                {r.events
                  .filter((e) => e[3] >= lo && e[3] <= hi)
                  .map((e, j) => (
                    <Link key={j} to={refPath(index.ref(e[0]))} aria-label={`${formatRef(index.ref(e[0]))}: ${describe(e)}`}>
                      <circle
                        cx={x(e[3])}
                        cy={cy}
                        r={hover === e ? 7 : 5}
                        fill={e[4] ? "var(--chart-surface)" : "var(--vol-bofm)"}
                        stroke={e[4] ? "var(--vol-bofm)" : "var(--chart-surface)"}
                        strokeWidth={2}
                        onMouseEnter={() => setHover(e)}
                        onMouseLeave={() => setHover(null)}
                      />
                    </Link>
                  ))}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-stone-500">
        <span className="flex items-center gap-1.5">
          <svg width="12" height="12" aria-hidden>
            <circle cx="6" cy="6" r="5" fill="var(--vol-bofm)" />
          </svg>
          The year the verse is set in
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="12" height="12" aria-hidden>
            <circle cx="6" cy="6" r="4" fill="none" stroke="var(--vol-bofm)" strokeWidth="2" />
          </svg>
          A year foretold (“six hundred years from the time…”)
        </span>
      </div>
      </Exportable>

      <h2 className="mb-2 mt-8 text-lg font-semibold">How much time each book covers</h2>
      <p className="mb-3 text-sm text-stone-500">From its first dated verse to its last. Some books linger over a few years; 4 Nephi passes through two centuries in a single chapter.</p>
      <table className="w-full max-w-xl text-sm">
        <thead className="text-left text-xs text-stone-500">
          <tr>
            <th className="py-1 font-medium">Book</th>
            <th className="py-1 text-right font-medium">Dated verses</th>
            <th className="py-1 text-right font-medium">Years after Lehi left</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {view.rows.map((r) => {
            const narrated = r.events.filter((e) => !e[4]).map((e) => e[3]);
            return (
              <tr key={r.book} className="border-t border-stone-100 dark:border-stone-800">
                <td className="py-1">{r.title}</td>
                <td className="py-1 text-right">{r.events.length}</td>
                <td className="py-1 text-right">{narrated.length ? `${Math.min(...narrated)}–${Math.max(...narrated)}` : "foretold only"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Connections
        links={[
          { to: "/insights/people?vol=bofm", label: "Book of Mormon people & places" },
          { to: "/insights/narrators", label: "Who tells each part (narrators)" },
          { to: "/insights/theme-trail?book=bofm/alma&t=war,joy", label: "War and joy across Alma" },
        ]}
      />
    </>
  );
}
