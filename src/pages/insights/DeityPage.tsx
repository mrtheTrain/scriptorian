import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { loadDeity, type DeityData } from "../../lib/insights";
import { loadLayout } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

/** One hue, light to dark (sequential): the share of the darkest step. */
const shade = (t: number) => (t <= 0 ? "transparent" : `color-mix(in oklab, var(--heat-strong) ${Math.round(12 + 88 * Math.sqrt(t))}%, var(--chart-surface))`);

/** A books × phrases heatmap (per 10,000 words), shared by Names for Deity and Signature phrases. */
export function BookHeatmap({
  load,
  title,
  intro,
  columnLabel = "name",
  cellLink,
  cellLinkLabel,
  links = [],
}: {
  load: () => Promise<DeityData>;
  title: string;
  intro: ReactNode;
  columnLabel?: string;
  /** Where a cell leads (another insight, for that book and column). */
  cellLink?: (book: { v: string; b: string; t: string }, column: { id: string; label: string }) => string | null;
  cellLinkLabel?: (book: { t: string }, column: { label: string }) => string;
  links?: { to: string; label: string }[];
}) {
  const data = useAsync(() => Promise.all([load(), loadLayout()]), [load]);
  const [scale, setScale] = useState<"name" | "all">("name");
  const [numbers, setNumbers] = useState(false);
  const [tip, setTip] = useState<{ text: string; to: string | null; label: string } | null>(null);

  const table = useMemo(() => {
    if (!data.data) return null;
    const [d, layout] = data.data;
    const rows = d.books.map((b) => {
      const book = layout.books[b.i];
      return { i: b.i, book, rates: b.counts.map((n) => (10000 * n) / book.words), counts: b.counts };
    });
    const colMax = d.names.map((_, k) => Math.max(...rows.map((r) => r.rates[k])));
    const allMax = Math.max(...colMax);
    const totals = d.names.map((_, k) => rows.reduce((s, r) => s + r.counts[k], 0));
    const byVol = new Map<string, typeof rows>();
    for (const r of rows) byVol.set(r.book.v, [...(byVol.get(r.book.v) ?? []), r]);
    return { names: d.names, byVol: [...byVol], colMax, allMax, totals };
  }, [data.data]);

  if (data.loading) return <Loading />;
  if (data.error || !table) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;

  return (
    <>
      <InsightHeader title={title}>{intro}</InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented
          label="Shading"
          value={scale}
          onChange={setScale}
          options={[
            ["name", `Compare within each ${columnLabel}`],
            ["all", `Compare all ${columnLabel}s`],
          ]}
        />
        <label className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
          <input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} className="accent-amber-600" /> Show numbers
        </label>
        <span className="text-sm text-stone-500" aria-live="polite">
          {tip ? tip.text : "Hover or tap a cell for details."}
          {tip?.to && (
            <Link to={tip.to} className="ml-2 font-semibold text-amber-700 hover:underline dark:text-amber-400">
              {tip.label} →
            </Link>
          )}
        </span>
      </div>
      <Exportable
        title={title}
        note={`Uses per 10,000 words in each book; darker means more, ${scale === "name" ? `compared within each ${columnLabel}` : `compared across all ${columnLabel}s`}.`}
        csv={() => ({
          header: ["Volume", "Book", ...table.names.flatMap((n) => [`${n.label} (uses)`, `${n.label} (per 10,000 words)`])],
          rows: table.byVol.flatMap(([vol, rows]) => rows.map((r) => [VOLUME_NAMES[vol], r.book.t, ...r.counts.flatMap((c, k) => [c, Math.round(r.rates[k] * 10) / 10])])),
        })}
      >
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <table className="border-separate border-spacing-0.5 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white dark:bg-stone-900" />
              {table.names.map((n, k) => (
                <th key={n.id} className="h-32 min-w-8 align-bottom font-medium text-stone-600 dark:text-stone-400">
                  <span className="mx-auto block w-4 whitespace-nowrap [writing-mode:vertical-rl] rotate-180" title={`${table.totals[k].toLocaleString()} uses in all`}>
                    {n.label}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.byVol.map(([vol, rows]) => (
              <Fragment key={vol}>
                <tr>
                  <th colSpan={table.names.length + 1} className="sticky left-0 bg-white pt-3 text-left font-semibold uppercase tracking-wide text-stone-500 dark:bg-stone-900">
                    <span className="flex items-center gap-2 px-2">
                      <VolumeSwatch vol={vol} /> {VOLUME_NAMES[vol]}
                    </span>
                  </th>
                </tr>
                {rows.map((r) => (
                  <tr key={r.i}>
                    <th className="sticky left-0 z-10 max-w-36 truncate bg-white px-2 text-left font-normal dark:bg-stone-900">
                      <Link to={`/explore/${r.book.v}/${r.book.b}`} className="hover:underline">
                        {r.book.t}
                      </Link>
                    </th>
                    {r.rates.map((rate, k) => {
                      const t = rate / (scale === "name" ? table.colMax[k] || 1 : table.allMax);
                      const detail = {
                        text: `${r.book.t} · ${table.names[k].label}: ${r.counts[k].toLocaleString()} uses, ${rate.toFixed(1)} per 10,000 words.`,
                        to: cellLink?.(r.book, table.names[k]) ?? null,
                        label: cellLinkLabel?.(r.book, table.names[k]) ?? "Open",
                      };
                      return (
                        <td
                          key={k}
                          title={detail.text}
                          onMouseEnter={() => setTip(detail)}
                          onClick={() => setTip(detail)}
                          className={`h-6 min-w-8 rounded-[3px] text-center tabular-nums ${cellLink ? "cursor-pointer" : ""}`}
                          style={{ background: r.counts[k] ? shade(t) : "var(--heat-none)", color: t > 0.45 ? "var(--heat-ink)" : undefined }}
                        >
                          {numbers && r.counts[k] > 0 ? (rate >= 10 ? Math.round(rate) : rate.toFixed(1)) : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
        <span>Fewer</span>
        {[0.05, 0.2, 0.4, 0.6, 0.8, 1].map((t) => (
          <span key={t} className="inline-block h-3 w-6 rounded-sm" style={{ background: shade(t) }} />
        ))}
        <span>More</span>
        <span className="ml-3 inline-block h-3 w-6 rounded-sm" style={{ background: "var(--heat-none)" }} /> <span>None</span>
      </div>
      </Exportable>
      <Connections links={links} />
    </>
  );
}

export default function DeityPage() {
  return (
    <BookHeatmap
      load={loadDeity}
      title="Names for Deity"
      cellLink={(book, col) => (/^(?:the )?\w+$/.test(col.label) ? `/insights/theme-trail?book=${book.v}/${book.b}&w=${col.label.replace(/^the /, "").toLowerCase()}` : `/insights/phrases?book=${book.v}/${book.b}`)}
      cellLinkLabel={(book, col) => (/^(?:the )?\w+$/.test(col.label) ? `Trace “${col.label.replace(/^the /, "")}” across ${book.t}` : `Favorite phrases of ${book.t}`)}
      links={[
        { to: "/insights/formulas", label: "Signature phrases" },
        { to: "/insights/web?w=redeemer,lamb,messiah", label: "Word web: Redeemer, Lamb, Messiah" },
      ]}
      intro={
          <p>
            How often each book uses each name or title, per 10,000 words. Stronger color means more. Phrases are counted whole, so “Lord God” isn't also counted as “Lord”
            and “God”.
          </p>
      }
    />
  );
}
