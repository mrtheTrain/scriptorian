import { useMemo, useState } from "react";
import { Link } from "react-router";
import { loadFingerprints, type Fingerprint } from "../../lib/insights";
import { formatRef, loadVerseIndex, refPath } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

type Measure = "perVerse" | "perSentence" | "letters" | "richness";
const MEASURES: { id: Measure; label: string; text: string; unit: string }[] = [
  { id: "perVerse", label: "Verse length", text: "Average words per verse.", unit: "words" },
  { id: "perSentence", label: "Sentence length", text: "Average words per sentence (to a period, question mark or exclamation).", unit: "words" },
  { id: "letters", label: "Word length", text: "Average letters per word.", unit: "letters" },
  { id: "richness", label: "Vocabulary", text: "Different words in a typical 500-word stretch (a fair measure of vocabulary range, whatever a book's length).", unit: "%" },
];

export default function FingerprintsPage() {
  const data = useAsync(() => Promise.all([loadFingerprints(), loadVerseIndex()]), []);
  const [measure, setMeasure] = useState<Measure>("perVerse");

  const rows = useMemo(() => {
    if (!data.data) return null;
    const [fp, index] = data.data;
    return fp.map((f) => ({ ...f, book: index.layout.books[f.i] }));
  }, [data.data]);

  if (data.loading) return <Loading />;
  if (data.error || !rows || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const index = data.data[1];
  const m = MEASURES.find((x) => x.id === measure)!;
  const values = rows.map((r) => r[measure]);
  const lo = Math.min(...values), hi = Math.max(...values);
  const pos = (v: number) => (100 * (v - lo)) / (hi - lo || 1);
  const sorted = [...rows].sort((a, b) => b[measure] - a[measure]);
  const extremes = [sorted[0], sorted[sorted.length - 1]];

  return (
    <>
      <InsightHeader title="Book fingerprints">
        <p>How each book is written: the length of its verses, sentences and words, and the range of its vocabulary. Each dot is a book.</p>
      </InsightHeader>
      <div className="mb-2">
        <Segmented label="Measure" value={measure} onChange={setMeasure} options={MEASURES.map((x) => [x.id, x.label])} />
      </div>
      <p className="mb-4 text-sm text-stone-500">
        {m.text} Highest: <strong className="text-stone-700 dark:text-stone-300">{extremes[0].book.t}</strong> ({extremes[0][measure]}); lowest:{" "}
        <strong className="text-stone-700 dark:text-stone-300">{extremes[1].book.t}</strong> ({extremes[1][measure]}).
      </p>

      <Exportable
        title="Book fingerprints"
        subtitle={m.label}
        note={`${m.text} Each dot is a book.`}
        csv={() => ({
          header: ["Volume", "Book", "Verses", "Words", ...MEASURES.map((x) => (x.unit === "%" ? `${x.label} (% different words in 500)` : `${x.label} (average ${x.unit})`)), "Longest verse", "Longest verse words"],
          rows: rows.map((r) => [VOLUME_NAMES[r.book.v], r.book.t, r.verses, r.words, ...MEASURES.map((x) => r[x.id]), formatRef(index.ref(r.longest[0])), r.longest[1]]),
        })}
      >
      <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        {Object.keys(VOLUME_NAMES).map((v) => {
          const list = rows.filter((r) => r.book.v === v);
          return (
            <div key={v} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr]">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <VolumeSwatch vol={v} /> {VOLUME_NAMES[v].replace("Doctrine and Covenants", "D&C").replace("Pearl of Great Price", "PGP")}
              </span>
              <div className="relative h-8 rounded bg-stone-100 dark:bg-stone-800">
                {list.map((r) => (
                  <Link
                    key={r.i}
                    to={`/explore/${r.book.v}/${r.book.b}`}
                    title={`${r.book.t}: ${r[measure]} ${m.unit}`}
                    aria-label={`${r.book.t}: ${r[measure]} ${m.unit}`}
                    className="absolute top-1/2 block size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 hover:z-10 hover:scale-150"
                    style={{ left: `${2 + 0.96 * pos(r[measure])}%`, background: `var(--vol-${v})`, borderColor: "var(--chart-surface)" }}
                  />
                ))}
              </div>
            </div>
          );
        })}
        <div className="grid grid-cols-[6.5rem_1fr] text-xs text-stone-500 sm:grid-cols-[10rem_1fr]">
          <span />
          <span className="flex justify-between tabular-nums">
            <span>
              {lo} {m.unit}
            </span>
            <span>
              {hi} {m.unit}
            </span>
          </span>
        </div>
      </div>

      </Exportable>
      <details className="mt-6" open>
        <summary className="cursor-pointer text-sm font-medium text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100">Every book, sorted by {m.label.toLowerCase()}</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-stone-500">
              <tr>
                <th className="py-1 font-medium">Book</th>
                {MEASURES.map((x) => (
                  <th key={x.id} className={`py-1 text-right font-medium ${x.id === measure ? "text-stone-900 dark:text-stone-100" : ""}`}>
                    {x.label}
                  </th>
                ))}
                <th className="py-1 pl-3 font-medium">Longest verse</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {sorted.map((r: Fingerprint & { book: { t: string; v: string } }) => {
                const ref = index.ref(r.longest[0]);
                return (
                  <tr key={r.i} className="border-t border-stone-100 dark:border-stone-800">
                    <td className="py-1">
                      <span className="flex items-center gap-1.5">
                        <VolumeSwatch vol={r.book.v} /> {r.book.t}
                      </span>
                    </td>
                    {MEASURES.map((x) => (
                      <td key={x.id} className={`py-1 text-right ${x.id === measure ? "font-semibold" : ""}`}>
                        {r[x.id]}
                      </td>
                    ))}
                    <td className="py-1 pl-3">
                      <Link to={refPath(ref)} className="text-amber-700 hover:underline dark:text-amber-400">
                        {formatRef(ref)}
                      </Link>{" "}
                      <span className="text-xs text-stone-500">({r.longest[1]} words)</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
      <Connections links={[
          { to: `/insights/compare?a=${extremes[0].book.v}/${extremes[0].book.b}&b=${extremes[1].book.v}/${extremes[1].book.b}`, label: `Compare ${extremes[0].book.t} and ${extremes[1].book.t}` },
          { to: "/insights/formulas", label: "Signature phrases" },
          { to: "/insights/unique", label: "Words of one book" },
        ]} />
    </>
  );
}
