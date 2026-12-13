import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { loadNumbers } from "../../lib/insights";
import { loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import VerseList from "../../components/VerseList";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Pager, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const VOLS = ["ot", "nt", "bofm", "dc", "pgp"];
const PAGE = 10;

/** Numbers written in words, so a verse can be matched by its number's spelling. */
const WORDS: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten", 11: "eleven", 12: "twelve", 13: "thirteen", 14: "fourteen", 15: "fifteen", 16: "sixteen", 17: "seventeen", 18: "eighteen", 19: "nineteen", 20: "twenty", 30: "thirty", 40: "forty", 50: "fifty", 60: "sixty", 70: "seventy", 80: "eighty", 90: "ninety", 100: "hundred", 1000: "thousand" };

export default function NumbersPage() {
  const [params, setParams] = useSearchParams();
  const data = useAsync(() => Promise.all([loadNumbers(), loadVerseIndex()]), []);
  const [order, setOrder] = useState<"often" | "value">("often");
  const [page, setPage] = useState(0);
  const picked = Number(params.get("n") ?? 40);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [nums] = data.data;
    const top = nums.slice(0, 40);
    const list = order === "value" ? [...top].sort((a, b) => a.value - b.value) : top;
    return { list, max: Math.max(...top.map((x) => x.n)), current: nums.find((x) => x.value === picked) };
  }, [data.data, order, picked]);

  if (data.loading) return <Loading />;
  if (data.error || !view || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const index = data.data[1];
  const cur = view.current;

  return (
    <>
      <InsightHeader title="Numbers in scripture">
        <p>Every number written in the text (“forty days”, “twelve tribes”, “seventy times seven”), counted by value. “One” is left out because it is usually a pronoun, and ordinals (“the third day”) aren't counted as amounts.</p>
      </InsightHeader>
      <div className="mb-3">
        <Segmented
          label="Order"
          value={order}
          onChange={setOrder}
          options={[
            ["often", "Most often"],
            ["value", "In order"],
          ]}
        />
      </div>
      <div className="mb-6">
      <Exportable
        title="Numbers in scripture"
        note="How often each number is written out in the text, by value. “One” and ordinals (“the third day”) aren't counted."
        csv={() => ({
          header: ["Number", "Mentions", ...VOLS.map((v) => VOLUME_NAMES[v])],
          rows: data.data![0].map((x) => [x.value, x.n, ...VOLS.map((v) => x.byVol[v] ?? 0)]),
        })}
      >
      <div className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
        <ul className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
          {view.list.map((x) => (
            <li key={x.value}>
              <button
                onClick={() => {
                  setPage(0);
                  setParams({ n: String(x.value) }, { replace: true });
                }}
                aria-pressed={x.value === picked}
                className={`grid w-full grid-cols-[3.5rem_1fr_3rem] items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-stone-100 dark:hover:bg-stone-800 ${x.value === picked ? "bg-amber-50 dark:bg-stone-800" : ""}`}
                title={VOLS.filter((v) => x.byVol[v]).map((v) => `${VOLUME_NAMES[v]}: ${x.byVol[v]}`).join(" · ")}
              >
                <span className="text-right font-semibold tabular-nums">{x.value.toLocaleString()}</span>
                {/* Stacked by volume, with a 2px gap between segments. */}
                <span className="flex h-3 gap-[2px]" style={{ width: `${Math.max(3, (100 * x.n) / view.max)}%` }}>
                  {VOLS.filter((v) => x.byVol[v]).map((v, k, arr) => (
                    <span key={v} className={k === arr.length - 1 ? "rounded-r-[4px]" : ""} style={{ flex: x.byVol[v], background: `var(--vol-${v})` }} />
                  ))}
                </span>
                <span className="text-xs tabular-nums text-stone-500">{x.n}</span>
              </button>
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
      </div>
      {cur && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">
            {cur.value.toLocaleString()}: {cur.n} mentions
          </h2>
          <p className="mb-2 text-sm text-stone-500">
            {VOLS.filter((v) => cur.byVol[v]).map((v) => `${VOLUME_NAMES[v]} ${cur.byVol[v]}`).join(" · ")}
            {cur.verses.length >= 400 ? " · first 400 verses listed" : ""}
          </p>
          <VerseList index={index} ids={cur.verses.slice(page * PAGE, page * PAGE + PAGE)} highlight={() => (WORDS[cur.value] ? [WORDS[cur.value]] : [])} />
          <Pager page={page} pages={Math.ceil(cur.verses.length / PAGE)} onPage={setPage} />
        </section>
      )}
      <Connections links={[
          ...(WORDS[picked] ? [{ to: `/insights/web?w=${WORDS[picked]}`, label: `Word web for “${WORDS[picked]}”` }] : []),
          { to: "/insights/timeline", label: "Book of Mormon timeline (dated years)" },
          { to: "/insights/nature", label: "Nature in scripture" },
        ]} />
    </>
  );
}
