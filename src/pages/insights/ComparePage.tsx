import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { loadBook } from "../../lib/scriptures";
import { loadLayout } from "../../lib/stats";
import { countWords, isContentWord, keyness } from "../../lib/textstats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, BookSelect, InsightHeader } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const SIDES = [
  { color: "var(--vol-ot)", label: "A" },
  { color: "var(--vol-nt)", label: "B" },
];

/** Compare two books: the words each uses far more than the other (log-likelihood), and what they share. */
export default function ComparePage() {
  const [params, setParams] = useSearchParams();
  const a = params.get("a") ?? "bofm/alma";
  const b = params.get("b") ?? "bofm/hel";
  const layout = useAsync(loadLayout, []);
  const data = useAsync(async () => {
    const [va, ba] = a.split("/"), [vb, bb] = b.split("/");
    const [A, B] = await Promise.all([loadBook(va, ba), loadBook(vb, bb)]);
    return [A, B] as const;
  }, [a, b]);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [A, B] = data.data;
    const ca = countWords(A.chapters.flatMap((c) => c.verses));
    const cb = countWords(B.chapters.flatMap((c) => c.verses));
    const words = new Set([...ca.counts.keys(), ...cb.counts.keys()].filter(isContentWord));
    const scored = [...words].map((w) => {
      const x = ca.counts.get(w) ?? 0, y = cb.counts.get(w) ?? 0;
      return { w, x, y, g: keyness(x, ca.total, y, cb.total) };
    });
    const moreA = scored.filter((s) => s.g > 10.83 && s.x >= 3).sort((p, q) => q.g - p.g).slice(0, 30);
    const moreB = scored.filter((s) => s.g < -10.83 && s.y >= 3).sort((p, q) => p.g - q.g).slice(0, 30);
    // Shared: common to both at similar rates, among each book's frequent words.
    const shared = scored
      .filter((s) => s.x >= 5 && s.y >= 5 && Math.abs(s.g) < 3.84)
      .sort((p, q) => q.x / ca.total + q.y / cb.total - (p.x / ca.total + p.y / cb.total))
      .slice(0, 30);
    return { A, B, ca, cb, moreA, moreB, shared };
  }, [data.data]);

  if (layout.loading) return <Loading />;
  if (layout.error || !layout.data) return <Problem>The book list couldn't be loaded.</Problem>;
  const set = (k: "a" | "b", v: string) => setParams({ a, b, [k]: v }, { replace: true });
  const per10k = (n: number, total: number) => ((10000 * n) / total).toFixed(1);

  const Column = ({ side, title, list, own, other }: { side: 0 | 1; title: string; list: { w: string; x: number; y: number; g: number }[]; own: "x" | "y"; other: "x" | "y" }) => {
    const max = Math.max(1, ...list.map((s) => Math.abs(s.g)));
    return (
      <section className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <span className="inline-block size-3 rounded-sm" style={{ background: SIDES[side].color }} aria-hidden /> {title}
        </h2>
        {list.length === 0 ? (
          <p className="text-sm text-stone-500">No words stand out strongly.</p>
        ) : (
          <ul className="space-y-0.5 text-sm">
            {list.map((s) => (
              <li key={s.w} className="grid grid-cols-[7rem_1fr_auto] items-center gap-2" title={`${s[own]} uses here, ${s[other]} in the other book`}>
                <Link to={`/insights/web?w=${encodeURIComponent(s.w)}`} title={`Word web for “${s.w}”`} className="truncate font-medium hover:underline">
                  {s.w}
                </Link>
                <span className="h-2.5">
                  <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(2, (100 * Math.abs(s.g)) / max)}%`, background: SIDES[side].color }} />
                </span>
                <span className="text-xs tabular-nums text-stone-500">
                  {s[own]} vs {s[other]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <>
      <InsightHeader title="Compare two books">
        <p>The words each book uses far more than the other (by log-likelihood), and the words both lean on alike. Numbers are uses in each book.</p>
      </InsightHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="inline-block size-3 rounded-sm" style={{ background: SIDES[0].color }} aria-hidden />
        <BookSelect books={layout.data.books} value={a} onChange={(v) => set("a", v)} label="First book" />
        <span className="text-stone-400">and</span>
        <span className="inline-block size-3 rounded-sm" style={{ background: SIDES[1].color }} aria-hidden />
        <BookSelect books={layout.data.books} value={b} onChange={(v) => set("b", v)} label="Second book" />
        <button onClick={() => setParams({ a: b, b: a }, { replace: true })} className="rounded-full border border-stone-300 px-3 py-1 text-sm hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
          ⇄ Swap
        </button>
      </div>
      {data.loading && <Loading />}
      {data.error && <Problem>One of those books wasn't found. Choose both from the lists.</Problem>}
      {view && (
        <>
          <p className="mb-4 text-sm text-stone-500">
            {view.A.title}: {view.ca.total.toLocaleString()} words · {view.B.title}: {view.cb.total.toLocaleString()} words
          </p>
          <Exportable
            title="Compare two books"
            subtitle={`${view.A.title} and ${view.B.title}`}
            note="Words one book uses far more than the other (by log-likelihood), and words both use alike. Numbers are uses in each book."
            csv={() => ({
              header: ["Word", "Leans toward", `Uses in ${view.A.title}`, `Uses in ${view.B.title}`, "Log-likelihood (higher = more distinctive)"],
              rows: [
                ...view.moreA.map((x) => [x.w, view.A.title, x.x, x.y, Math.round(x.g * 10) / 10]),
                ...view.moreB.map((x) => [x.w, view.B.title, x.x, x.y, Math.round(x.g * 10) / 10]),
                ...view.shared.map((x) => [x.w, "both alike", x.x, x.y, Math.round(x.g * 10) / 10]),
              ],
            })}
          >
          <div className="grid gap-4 md:grid-cols-2">
            <Column side={0} title={`More in ${view.A.title}`} list={view.moreA} own="x" other="y" />
            <Column side={1} title={`More in ${view.B.title}`} list={view.moreB} own="y" other="x" />
          </div>
          <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
            <h2 className="mb-2 font-semibold">Words both lean on alike</h2>
            <ul className="flex flex-wrap gap-2 text-sm">
              {view.shared.map((s) => (
                <li key={s.w}>
                  <Link to={`/word/${encodeURIComponent(s.w)}`} className="inline-flex items-baseline gap-1.5 rounded-full border border-stone-200 px-2.5 py-0.5 hover:border-amber-400 dark:border-stone-700" title={`${per10k(s.x, view.ca.total)} vs ${per10k(s.y, view.cb.total)} per 10,000 words`}>
                    {s.w}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          </Exportable>
        </>
      )}
      <Connections links={[
          { to: `/insights/themes?books=${a},${b}`, label: "Their theme profiles" },
          { to: `/insights/phrases?book=${a}`, label: "Favorite phrases of the first book" },
          { to: `/insights/phrases?book=${b}`, label: "Favorite phrases of the second book" },
        ]} />
    </>
  );
}
