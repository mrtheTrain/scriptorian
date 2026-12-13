import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { loadLayout, loadWord, type WordInfo } from "../../lib/stats";
import Exportable from "../../components/Exportable";
import { useAsync } from "../../lib/useAsync";
import ForceGraph, { type GraphLink, type GraphNode } from "../../components/ForceGraph";
import { Connections, InsightHeader } from "./InsightsHub";

const START = "faith";

/**
 * A web of words: the chosen words and the words that most often share verses with them
 * (collocates by logDice, from the word index). Selecting a word adds its own threads.
 */
export default function WordWebPage() {
  const [params, setParams] = useSearchParams();
  const words = (params.get("w") ?? START).toLowerCase().split(",").filter(Boolean).slice(0, 6);
  const [per, setPer] = useState(12);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  const infos = useAsync(async () => {
    const list = await Promise.all(words.map(async (w) => [w, await loadWord(w)] as const));
    return list.filter((x): x is [string, WordInfo] => x[1] !== null);
  }, [words.join(",")]);

  const layout = useAsync(loadLayout, []);
  const graph = useMemo(() => {
    const nodes = new Map<string, GraphNode>();
    const links: GraphLink[] = [];
    const seeds = new Set(infos.data?.map(([w]) => w));
    for (const [w, info] of infos.data ?? []) {
      nodes.set(w, { id: w, label: w, value: info.n, color: "var(--color-amber-600)", detail: `${info.n.toLocaleString()} uses · chosen word` });
      for (const [other, shared, dice] of info.c.slice(0, per)) {
        if (!nodes.has(other)) nodes.set(other, { id: other, label: other, value: shared, color: "var(--color-stone-500)", detail: `${shared} verses with “${w}”` });
        links.push({ source: w, target: other, weight: Math.max(0.5, dice - 6) });
      }
    }
    // A companion that is itself a chosen word keeps the chosen color.
    for (const n of nodes.values()) if (seeds.has(n.id)) n.color = "var(--color-amber-600)";
    return { nodes: [...nodes.values()], links };
  }, [infos.data, per]);

  // Where the focus word is used most, to trace it there.
  const focus = selected ?? words[0];
  const focusInfo = infos.data?.find(([w]) => w === focus)?.[1];
  const topBook = focusInfo && layout.data ? layout.data.books[[...focusInfo.b].sort((a, b) => b[1] - a[1])[0][0]] : null;
  const connections = topBook
    ? [
        { to: `/insights/theme-trail?book=${topBook.v}/${topBook.b}&w=${encodeURIComponent(focus)}`, label: `Trace “${focus}” across ${topBook.t}` },
        { to: `/insights/phrases?book=${topBook.v}/${topBook.b}`, label: `Favorite phrases of ${topBook.t}` },
      ]
    : [];
  const setWords = (list: string[]) => setParams({ w: [...new Set(list)].join(",") }, { replace: true });
  const add = (e: FormEvent) => {
    e.preventDefault();
    const w = draft.trim().toLowerCase();
    if (w) setWords([...words, w].slice(-6));
    setDraft("");
  };
  const missing = words.filter((w) => infos.data && !infos.data.some(([x]) => x === w));

  return (
    <>
      <InsightHeader title="Word web">
        <p>
          Each word is joined to the words that most often share a verse with it, more than chance would explain. Thicker threads mean a closer bond. Select a word
          to add its own threads.
        </p>
      </InsightHeader>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {words.map((w) => (
          <span key={w} className="inline-flex items-center gap-1 rounded-full bg-amber-100 py-1 pl-3 pr-1 text-sm font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
            {w}
            <button onClick={() => setWords(words.filter((x) => x !== w))} aria-label={`Remove ${w}`} className="rounded-full px-1.5 hover:bg-amber-200 dark:hover:bg-amber-800">
              ✕
            </button>
          </span>
        ))}
        <form onSubmit={add} className="flex gap-1">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a word"
            aria-label="Add a word"
            className="w-32 rounded-full border border-stone-300 bg-white px-3 py-1 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900"
          />
          <button className="rounded-full bg-amber-600 px-3 py-1 text-sm font-semibold text-white hover:bg-amber-700">Add</button>
        </form>
        <label className="ml-auto flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400">
          Threads per word
          <input type="range" min={5} max={20} value={per} onChange={(e) => setPer(Number(e.target.value))} className="accent-amber-600" />
          <span className="w-5 tabular-nums">{per}</span>
        </label>
      </div>
      {missing.length > 0 && <p className="mb-2 text-sm text-stone-500">Not in the word index: {missing.join(", ")} (too rare, too common, or not in the scriptures).</p>}

      <Exportable
        title="Word web"
        subtitle={words.join(", ")}
        note="Lines join words that share verses more often than chance would explain; thicker lines, a closer bond."
        csv={() => ({
          header: ["Word", "Companion", "Verses with both", "Strength (logDice, up to 14)"],
          rows: (infos.data ?? []).flatMap(([w, info]) => info.c.slice(0, per).map(([o, n, d]) => [w, o, n, d])),
        })}
      >
      {infos.loading ? (
        <div className="aspect-[9/6] animate-pulse rounded-2xl bg-amber-100/40 dark:bg-stone-900" />
      ) : (
        <ForceGraph
          nodes={graph.nodes}
          links={graph.links}
          selected={selected}
          label={`Word web for ${words.join(", ")}`}
          labelCount={60}
          onSelect={(id) => {
            setSelected(id);
            if (!words.includes(id)) setWords([...words, id].slice(-6));
          }}
        />
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-stone-500">
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-full" style={{ background: "var(--color-amber-600)" }} /> Chosen words
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-full" style={{ background: "var(--color-stone-500)" }} /> Companion words
          </span>
        </span>
        {selected && (
          <Link to={`/word/${encodeURIComponent(selected)}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            Every verse with “{selected}” →
          </Link>
        )}
      </div>
      </Exportable>
      <Connections links={connections} />
    </>
  );
}
