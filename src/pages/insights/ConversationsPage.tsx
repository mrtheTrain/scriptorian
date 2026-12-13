import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { loadConversations } from "../../lib/insights";
import { formatRef, loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import ForceGraph, { type GraphLink, type GraphNode } from "../../components/ForceGraph";
import Exportable from "../../components/Exportable";
import VerseList from "../../components/VerseList";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Pager, Segmented, VOLUME_NAMES } from "./InsightsHub";

const SHORT: Record<string, string> = { ot: "OT", nt: "NT", bofm: "BoM", dc: "D&C", pgp: "PGP" };
const GROUPS = new Set(["the disciples", "the people", "his brethren", "the multitude", "the children of Israel", "the twelve"]);
const PAGE = 10;

/** Who speaks, and who speaks to whom: "X said unto Y" and its kin, from the text. */
export default function ConversationsPage() {
  const [params, setParams] = useSearchParams();
  const vol = params.get("vol") ?? "all";
  const picked = params.get("s"); // a speaker, or "speaker→listener"
  const [page, setPage] = useState(0);
  const data = useAsync(() => Promise.all([loadConversations(), loadVerseIndex()]), []);
  const set = (patch: Record<string, string | null>) => {
    setPage(0);
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries({ vol, s: picked, ...patch })) if (v && !(k === "vol" && v === "all")) next[k] = v;
    setParams(next, { replace: true });
  };

  const view = useMemo(() => {
    if (!data.data) return null;
    const [c, index] = data.data;
    const inScope = (ids: number[]) => (vol === "all" ? ids : ids.filter((id) => index.ref(id).volume === vol));
    const speakers = c.speakers
      .map((s) => ({ ...s, label: s.vol === "all" || vol !== "all" ? s.name : `${s.name} (${SHORT[s.vol]})`, ids: inScope(s.verses) }))
      .filter((s) => s.ids.length > 0)
      .sort((a, b) => b.ids.length - a.ids.length);
    const pairs = c.pairs
      .map((p) => ({ ...p, ids: inScope(p.verses) }))
      .filter((p) => p.ids.length > 0);
    // The network: every named participant, joined by how often one speaks to the other.
    const nodeOf = (name: string, v: string) => (name === "The Lord" || name === "Jesus" || GROUPS.has(name) || vol !== "all" ? name : `${name} (${SHORT[v]})`);
    const nodes = new Map<string, GraphNode>();
    const weights = new Map<string, number>();
    for (const p of pairs) {
      const a = nodeOf(p.speaker, p.vol), b = nodeOf(p.listener, p.vol);
      for (const n of [a, b]) {
        const cur = nodes.get(n);
        const base = n.replace(/ \(.*$/, "");
        nodes.set(n, {
          id: n,
          label: n,
          value: (cur?.value ?? 0) + p.ids.length,
          color: base === "The Lord" || base === "Jesus" ? "var(--color-amber-600)" : GROUPS.has(base) ? "var(--kind-people)" : "var(--kind-person)",
          shape: GROUPS.has(base) ? "diamond" : "circle",
          detail: base === "The Lord" || base === "Jesus" ? "Deity" : GROUPS.has(base) ? "A group addressed" : "Person",
        });
      }
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      weights.set(key, (weights.get(key) ?? 0) + p.ids.length);
    }
    const links: GraphLink[] = [...weights].map(([k, w]) => ({ source: k.split("|")[0], target: k.split("|")[1], weight: w }));
    return { index, speakers, pairs, nodes: [...nodes.values()], links, nodeOf };
  }, [data.data, vol]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const { index } = view;
  const max = Math.max(1, ...view.speakers.slice(0, 25).map((s) => s.ids.length));

  // What's picked: a speaker ("Alma") or a pair ("Alma→Zeezrom").
  const pickedPair = picked?.includes("→") ? view.pairs.find((p) => `${view.nodeOf(p.speaker, p.vol)}→${view.nodeOf(p.listener, p.vol)}` === picked) : undefined;
  const pickedSpeaker = !pickedPair && picked ? view.speakers.find((s) => s.label === picked) : undefined;
  const pickedIds = pickedPair?.ids ?? pickedSpeaker?.ids ?? [];
  const pickedName = (pickedSpeaker?.name ?? pickedPair?.speaker ?? "").replace(/ \(.*$/, "");
  const pickedVol = pickedSpeaker?.vol ?? pickedPair?.vol ?? (vol === "all" ? "" : vol);

  return (
    <>
      <InsightHeader title="Conversations">
        <p>
          Who speaks in the scriptures, and who speaks to whom: every “X said unto Y” (and spake, answered, cried, saith, commanded). Most often the listener is only
          “him” or “them”, so the network shows the conversations where the text names both.
        </p>
      </InsightHeader>
      <div className="mb-4">
        <Segmented label="Volume" value={vol} onChange={(v) => set({ vol: v, s: null })} options={[["all", "All"], ...Object.keys(VOLUME_NAMES).map((v) => [v, SHORT[v]] as [string, string])]} />
      </div>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Who speaks most</h2>
        <Exportable
          title="Who speaks most"
          subtitle={vol === "all" ? "All the scriptures" : VOLUME_NAMES[vol]}
          note="Verses where the text says this speaker said, spake, answered, cried, saith or commanded."
          csv={() => ({ header: ["Speaker", "Verses where they speak"], rows: view.speakers.map((s) => [s.label, s.ids.length]) })}
        >
          <ul className="grid gap-x-6 gap-y-0.5 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 dark:border-stone-800 dark:bg-stone-900">
            {view.speakers.slice(0, 26).map((s) => (
              <li key={s.label}>
                <button
                  onClick={() => set({ s: s.label })}
                  aria-pressed={picked === s.label}
                  className={`grid w-full grid-cols-[8rem_1fr_2.5rem] items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-stone-100 dark:hover:bg-stone-800 ${picked === s.label ? "bg-amber-50 dark:bg-stone-800" : ""}`}
                >
                  <span className="truncate font-medium">{s.label}</span>
                  <span className="h-3">
                    <span className="block h-full rounded-r-[4px] bg-amber-600 dark:bg-amber-500" style={{ width: `${Math.max(2, (100 * s.ids.length) / max)}%` }} />
                  </span>
                  <span className="text-right text-xs tabular-nums text-stone-500">{s.ids.length}</span>
                </button>
              </li>
            ))}
          </ul>
        </Exportable>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Who speaks to whom</h2>
        {view.nodes.length === 0 ? (
          <p className="text-stone-500">No conversation here names both the speaker and the listener.</p>
        ) : (
          <Exportable
            title="Who speaks to whom"
            subtitle={vol === "all" ? "All the scriptures" : VOLUME_NAMES[vol]}
            note="Lines join a speaker and a listener when the text names both (“X said unto Y”); thicker lines, more verses."
            csv={() => ({
              header: ["Speaker", "Listener", "Volume", "Verses", "Where"],
              rows: view.pairs.map((p) => [p.speaker, p.listener, p.vol === "all" ? "All" : VOLUME_NAMES[p.vol], p.ids.length, p.ids.map((id) => formatRef(index.ref(id))).join("; ")]),
            })}
          >
            <ForceGraph nodes={view.nodes} links={view.links} label="Network of who speaks to whom" labelCount={40} selected={picked && !picked.includes("→") ? picked : null} onSelect={(id) => set({ s: id })} />
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-stone-500">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-full bg-amber-600" /> The Lord, Jesus
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-full" style={{ background: "var(--kind-person)" }} /> People
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rotate-45 rounded-[2px]" style={{ background: "var(--kind-people)" }} /> Groups addressed
              </span>
            </div>
          </Exportable>
        )}
        <ul className="mt-3 flex flex-wrap gap-1.5 text-sm">
          {view.pairs.slice(0, 30).map((p) => {
            const key = `${view.nodeOf(p.speaker, p.vol)}→${view.nodeOf(p.listener, p.vol)}`;
            return (
              <li key={key}>
                <button onClick={() => set({ s: key })} aria-pressed={picked === key} className={`rounded-full border px-2.5 py-0.5 ${picked === key ? "border-amber-500 bg-amber-100 font-semibold dark:bg-amber-900/40" : "border-stone-200 hover:border-amber-400 dark:border-stone-700"}`}>
                  {key} <span className="text-xs tabular-nums text-stone-500">{p.ids.length}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {pickedIds.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">
            {pickedPair ? `${pickedPair.speaker} speaks to ${pickedPair.listener}` : `${pickedName} speaks`} ({pickedIds.length})
          </h2>
          <VerseList index={index} ids={pickedIds.slice(page * PAGE, page * PAGE + PAGE)} highlight={() => [pickedName === "The Lord" ? "Lord" : pickedName, ...(pickedPair ? [pickedPair.listener.replace(/^the |^his /, "")] : [])]} />
          <Pager page={page} pages={Math.ceil(pickedIds.length / PAGE)} onPage={setPage} />
        </section>
      )}

      <Connections
        links={[
          ...(pickedName && pickedName !== "The Lord" && pickedName !== "Jesus" ? [{ to: `/insights/people?vol=${pickedVol || "all"}&name=${encodeURIComponent(pickedName)}`, label: `${pickedName} among people & places` }] : []),
          ...(pickedName === "The Lord" || pickedName === "Jesus" ? [{ to: "/insights/deity", label: "Names for Deity" }] : []),
          { to: "/insights/narrators", label: "Narrators (who tells the story)" },
          { to: "/insights/questions", label: "Every question asked" },
        ]}
      />
    </>
  );
}
