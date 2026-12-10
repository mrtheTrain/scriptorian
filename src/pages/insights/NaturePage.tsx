import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { loadNature } from "../../lib/insights";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";
import VerseList from "../../components/VerseList";
import { loadVerseIndex } from "../../lib/stats";

const PAGE = 20;

/** The verses counted for a word that's counted in one sense only (e.g. "bear", the animal). */
function SenseVerses({ word, note, ids, onClose }: { word: string; note: string; ids: number[]; onClose: () => void }) {
  const index = useAsync(loadVerseIndex, []);
  const [page, setPage] = useState(0);
  const pages = Math.ceil(ids.length / PAGE);
  const here = useRef<HTMLElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, []);
  return (
    <section ref={here} className="mt-4 scroll-mt-20 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">
          “{word}”: {note} ({ids.length} {ids.length === 1 ? "verse" : "verses"})
        </h2>
        <button onClick={onClose} className="text-sm text-amber-700 hover:underline dark:text-amber-400">
          Close
        </button>
      </div>
      <p className="mt-1 text-sm text-stone-500">
        Only these uses are counted. <Link to={`/word/${encodeURIComponent(word)}`} className="text-amber-700 hover:underline dark:text-amber-400">Every use of “{word}”</Link>
      </p>
      {index.data ? <VerseList index={index.data} ids={ids.slice(page * PAGE, page * PAGE + PAGE)} highlight={() => [word]} /> : <Loading />}
      {pages > 1 && (
        <div className="mt-2 flex items-center gap-3 text-sm">
          <button disabled={page === 0} onClick={() => setPage(page - 1)} className="text-amber-700 hover:underline disabled:opacity-40 dark:text-amber-400">← Previous</button>
          <span className="text-stone-500">{page + 1} of {pages}</span>
          <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="text-amber-700 hover:underline disabled:opacity-40 dark:text-amber-400">Next →</button>
        </div>
      )}
    </section>
  );
}

const VOLS = ["ot", "nt", "bofm", "dc", "pgp"];

export default function NaturePage() {
  const data = useAsync(loadNature, []);
  const [cat, setCat] = useState("animals");
  const [measure, setMeasure] = useState<"count" | "rate">("count");
  const [sensePick, setSensePick] = useState<string | null>(null);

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
        note="Uses of each word across the scriptures, split by volume. Words with other meanings are counted only in their nature sense."
        csv={() => ({
          header: ["Category", "Word", "Total uses", ...VOLS.map((v) => VOLUME_NAMES[v])],
          rows: d.categories.flatMap((cat) => cat.words.map(([w, by]) => [cat.label, w, VOLS.reduce((s, v) => s + (by[v] ?? 0), 0), ...VOLS.map((v) => by[v] ?? 0)])),
        })}
      >
      <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <ul className="space-y-0.5">
          {words.map(([w, by]) => (
            <li key={w} className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-2 text-sm sm:grid-cols-[8rem_1fr_4rem]">
              {d.senses?.[w] ? (
                <button onClick={() => setSensePick(w)} title={`Counted as ${d.senses[w].note}`} aria-label={`${w}, counted as ${d.senses[w].note}`} className="truncate text-left font-medium hover:underline">
                  {w}
                  <span aria-hidden className="text-amber-700 dark:text-amber-400">*</span>
                </button>
              ) : (
                <Link to={`/word/${encodeURIComponent(w)}`} className="truncate font-medium hover:underline">
                  {w}
                </Link>
              )}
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
      {sensePick && d.senses?.[sensePick] && (
        <SenseVerses key={sensePick} word={sensePick} note={d.senses[sensePick].note} ids={d.senses[sensePick].verses} onClose={() => setSensePick(null)} />
      )}
      <p className="mt-3 text-xs text-stone-500">
        Words counted: {c.words.map(([w]) => w).join(", ")}. Select a word for every verse it's in.
        {c.words.some(([w]) => d.senses?.[w]) && (
          <>
            {" "}
            * Counted in one sense only:{" "}
            {c.words
              .filter(([w]) => d.senses?.[w])
              .map(([w]) => `${w} (${d.senses![w].note})`)
              .join("; ")}
            .
          </>
        )}
      </p>
      <Connections links={[
          { to: `/insights/web?w=${words.slice(0, 5).map(([w]) => w).join(",")}`, label: `${c.label} as a word web` },
          { to: `/insights/theme-trail?w=${words[0]?.[0] ?? ""}&book=ot/ps`, label: `Trace “${words[0]?.[0] ?? ""}” through Psalms` },
          { to: "/insights/numbers", label: "Numbers in scripture" },
        ]} />
    </>
  );
}
