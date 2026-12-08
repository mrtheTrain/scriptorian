import { useState } from "react";
import { Link } from "react-router";
import { loadNature } from "../../lib/insights";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const VOLS = ["ot", "nt", "bofm", "dc", "pgp"];

export default function NaturePage() {
  const data = useAsync(loadNature, []);
  const [cat, setCat] = useState("animals");
  const [measure, setMeasure] = useState<"count" | "rate">("count");

  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const d = data.data;
  const c = d.categories.find((x) => x.id === cat) ?? d.categories[0];
  const value = (by: Record<string, number>, v: string) => (measure === "count" ? (by[v] ?? 0) : (100000 * (by[v] ?? 0)) / d.volWords[v]);
  const total = (by: Record<string, number>) => VOLS.reduce((s, v) => s + value(by, v), 0);
  const words = [...c.words].sort((a, b) => total(b[1]) - total(a[1]));
  const max = Math.max(1, ...words.map(([, by]) => total(by)));

  return (
    <>
      <InsightHeader title="Nature in scripture">
        <p>The natural world the scriptures speak through: animals, plants, colors, metals and stones, sky and water. Bars are split by volume.</p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Category" value={c.id} onChange={setCat} options={d.categories.map((x) => [x.id, x.label])} />
        <Segmented
          label="Measure"
          value={measure}
          onChange={setMeasure}
          options={[
            ["count", "Uses"],
            ["rate", "Per 100,000 words of each volume"],
          ]}
        />
      </div>
      <Exportable
        title="Nature in scripture"
        subtitle={c.label}
        csv={() => ({
          header: ["Category", "Word", "Total uses", ...VOLS.map((v) => VOLUME_NAMES[v])],
          rows: d.categories.flatMap((cat) => cat.words.map(([w, by]) => [cat.label, w, VOLS.reduce((s, v) => s + (by[v] ?? 0), 0), ...VOLS.map((v) => by[v] ?? 0)])),
        })}
      >
      <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <ul className="space-y-0.5">
          {words.map(([w, by]) => (
            <li key={w} className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[8rem_1fr_4rem]">
              <Link to={`/word/${encodeURIComponent(w)}`} className="truncate font-medium hover:underline">
                {w}
              </Link>
              <span className="flex h-3 gap-[2px]" style={{ width: `${Math.max(2, (100 * total(by)) / max)}%` }} title={VOLS.filter((v) => by[v]).map((v) => `${VOLUME_NAMES[v]}: ${by[v]}`).join(" · ")}>
                {VOLS.filter((v) => value(by, v) > 0).map((v, k, arr) => (
                  <span key={v} className={k === arr.length - 1 ? "rounded-r-[4px]" : ""} style={{ flex: value(by, v), background: `var(--vol-${v})` }} />
                ))}
              </span>
              <span className="text-right text-xs tabular-nums text-stone-500">{measure === "count" ? total(by).toLocaleString() : total(by).toFixed(1)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-500">
          {VOLS.map((v) => (
            <span key={v} className="flex items-center gap-1">
              <span className="inline-block size-2.5 rounded-sm" style={{ background: `var(--vol-${v})` }} /> {VOLUME_NAMES[v]}
            </span>
          ))}
        </div>
      </div>
      </Exportable>
      <p className="mt-3 text-xs text-stone-500">Words counted: {c.words.map(([w]) => w).join(", ")}. Select a word for every verse it's in.</p>
      <Connections links={[
          { to: `/insights/web?w=${words.slice(0, 5).map(([w]) => w).join(",")}`, label: `${c.label} as a word web` },
          { to: `/insights/theme-trail?w=${words[0]?.[0] ?? ""}&book=ot/ps`, label: `Trace “${words[0]?.[0] ?? ""}” through Psalms` },
          { to: "/insights/numbers", label: "Numbers in scripture" },
        ]} />
    </>
  );
}
