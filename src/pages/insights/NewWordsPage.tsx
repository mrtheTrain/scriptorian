import { useState } from "react";
import { Link } from "react-router";
import { loadNewWords, type NewWord } from "../../lib/insights";
import { loadLayout } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";

type Vol = "bofm" | "dc" | "pgp";

/** Vocabulary the Book of Mormon, D&C and Pearl of Great Price use that the King James Bible never does. */
export default function NewWordsPage() {
  const data = useAsync(() => Promise.all([loadNewWords(), loadLayout()]), []);
  const [vol, setVol] = useState<Vol>("bofm");
  const [kind, setKind] = useState<"words" | "names">("words");

  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const [nw, layout] = data.data;
  const d = nw[vol];
  const list: NewWord[] = d[kind];
  const max = Math.max(1, ...list.map((w) => w[1]));

  return (
    <>
      <InsightHeader title="Words the Bible never uses">
        <p>
          Words in the Book of Mormon, Doctrine and Covenants and Pearl of Great Price that never appear in the King James Bible. Spelling differences (labor and labour, show and
          shew, forever and for ever) aren't counted as new.
        </p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Segmented label="Volume" value={vol} onChange={setVol} options={(["bofm", "dc", "pgp"] as Vol[]).map((v) => [v, VOLUME_NAMES[v]])} />
        <Segmented
          label="Kind"
          value={kind}
          onChange={setKind}
          options={[
            ["words", "Words"],
            ["names", "Names"],
          ]}
        />
      </div>
      <p className="mb-4 text-sm text-stone-500">
        {d.notInBible.toLocaleString()} of the {d.vocabulary.toLocaleString()} different words in the {VOLUME_NAMES[vol]} never appear in the Bible. The {list.length} most used{" "}
        {kind} (used at least twice) are shown, sized by uses.
      </p>
      <ul className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
        {list.map(([w, n, bookIdx]) => (
          <li key={w}>
            <Link
              to={`/word/${encodeURIComponent(w)}?in=${vol}`}
              title={`${n} uses in ${bookIdx.map((i) => layout.books[i].t).join(", ")}`}
              className="font-display text-stone-800 hover:text-amber-700 hover:underline dark:text-stone-200 dark:hover:text-amber-400"
              style={{ fontSize: `${0.85 + 1.3 * Math.sqrt(n / max)}rem` }}
            >
              {w}
            </Link>
            <span className="ml-0.5 text-xs tabular-nums text-stone-400">{n}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
