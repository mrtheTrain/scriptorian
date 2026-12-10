import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadNames, type NameKind } from "../../lib/insights";
import { loadVerseIndex, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import ForceGraph, { type GraphLink, type GraphNode } from "../../components/ForceGraph";
import VerseList from "../../components/VerseList";
import { Loading, Problem } from "../../ui";
import { Connections, Filters, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";
import { nodePath } from "../../lib/names";
import { pairsCsv, peopleCsv, type PeopleRow } from "../../lib/peopleCsv";

const KINDS: { id: NameKind; label: string; shape: GraphNode["shape"] }[] = [
  { id: "person", label: "People", shape: "circle" },
  { id: "place", label: "Places", shape: "square" },
  { id: "people", label: "Peoples & nations", shape: "diamond" },
];
const SINGULAR: Record<NameKind, string> = { person: "Person", place: "Place", people: "People or nation" };
const SHORT: Record<string, string> = { ot: "OT", nt: "NT", bofm: "BoM", dc: "D&C", pgp: "PGP" };

/** Verse id range of a volume or book. */
function scopeRange(index: VerseIndex, vol: string, book: string): [number, number] {
  if (!vol) return [0, Infinity];
  const books = index.layout.books;
  const list = books.map((b, i) => ({ b, i })).filter(({ b }) => b.v === vol && (!book || b.b === book));
  if (!list.length) return [0, -1];
  const first = index.bookStart(list[0].i);
  const lastBook = list[list.length - 1];
  return [first, index.bookStart(lastBook.i) + lastBook.b.c.reduce((a, n) => a + n, 0) - 1];
}

function Swatch({ kind }: { kind: NameKind }) {
  const color = `var(--kind-${kind})`;
  return (
    <svg width="12" height="12" aria-hidden className="shrink-0">
      {kind === "person" ? <circle cx="6" cy="6" r="5" fill={color} /> : kind === "place" ? <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill={color} /> : <rect x="2.5" y="2.5" width="7" height="7" rx="1" fill={color} transform="rotate(45 6 6)" />}
    </svg>
  );
}

export default function PeoplePage() {
  const [params, setParams] = useSearchParams();
  // "all" is kept in the URL; with no vol the page opens on the Book of Mormon.
  const volParam = params.get("vol") ?? "bofm";
  const vol = volParam === "all" ? "" : volParam;
  const book = params.get("book") ?? "";
  const selected = params.get("n");
  const kinds = new Set((params.get("kinds") ?? "person,place,people").split(","));
  const [size, setSize] = useState(60);
  const [versePage, setVersePage] = useState(0);
  const data = useAsync(() => Promise.all([loadNames(), loadVerseIndex()]), []);

  const set = (patch: Record<string, string | null>) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries({ vol: volParam, book, n: selected, kinds: [...kinds].join(","), ...patch })) if (v) next[k] = v;
    setVersePage(0);
    setParams(next, { replace: true });
  };

  const view = useMemo(() => {
    if (!data.data) return null;
    const [names, index] = data.data;
    const [lo, hi] = scopeRange(index, vol, book);
    const inScope = names.nodes.map((n) => n[3].filter((v) => v >= lo && v <= hi));
    const candidates = names.nodes.map((n, i) => ({ i, n, count: inScope[i].length })).filter((c) => c.count > 0 && kinds.has(c.n[1]));
    candidates.sort((a, b) => b.count - a.count);
    const kept = candidates.slice(0, size);
    const keptSet = new Set(kept.map((c) => c.i));
    // Labels that more than one node shares get their volume added.
    const labelCount = new Map<string, number>();
    for (const c of kept) labelCount.set(c.n[0], (labelCount.get(c.n[0]) ?? 0) + 1);
    const label = (i: number) => {
      const n = names.nodes[i];
      return (labelCount.get(n[0]) ?? 0) > 1 && n[2] !== "all" ? `${n[0]} (${SHORT[n[2]]})` : n[0];
    };
    // Who appears with whom: nodes sharing a verse.
    const byVerse = new Map<number, number[]>();
    for (const c of kept) for (const v of inScope[c.i]) byVerse.set(v, [...(byVerse.get(v) ?? []), c.i]);
    const weights = new Map<string, number>();
    for (const list of byVerse.values())
      for (let a = 0; a < list.length; a++)
        for (let b = a + 1; b < list.length; b++) {
          const key = list[a] < list[b] ? `${list[a]}:${list[b]}` : `${list[b]}:${list[a]}`;
          weights.set(key, (weights.get(key) ?? 0) + 1);
        }
    const links: GraphLink[] = [...weights].map(([k, w]) => {
      const [a, b] = k.split(":");
      return { source: a, target: b, weight: w };
    });
    const nodes: GraphNode[] = kept.map((c) => ({
      id: String(c.i),
      label: label(c.i),
      value: c.count,
      color: `var(--kind-${c.n[1]})`,
      shape: KINDS.find((k) => k.id === c.n[1])!.shape,
      detail: `${SINGULAR[c.n[1]]} · ${c.count.toLocaleString()} verses${vol ? "" : ` · ${n2(c.n[2])}`}`,
    }));
    const parents = new Map<number, [number, number][]>(), children = new Map<number, [number, number][]>();
    for (const [c, p, v] of names.family) {
      parents.set(c, [...(parents.get(c) ?? []), [p, v]]);
      children.set(p, [...(children.get(p) ?? []), [c, v]]);
    }
    return { names, index, nodes, links, inScope, keptSet, parents, children, weights, label, total: candidates.length };
  }, [data.data, vol, book, size, [...kinds].join(",")]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const { names, index } = view;
  // ?name= (from other insights) picks the most mentioned node with that name, in this volume if possible.
  const byName = params.get("name");
  const nameIndex = byName
    ? names.nodes
        .map((n, i) => ({ n, i }))
        .filter(({ n }) => n[0] === byName || n[0].startsWith(`${byName} (`) || n[0].endsWith(` ${byName}`))
        .sort((a, b) => Number(b.n[2] === vol || b.n[2] === "all") - Number(a.n[2] === vol || a.n[2] === "all") || b.n[3].length - a.n[3].length)[0]?.i
    : undefined;
  const sel = selected !== null && names.nodes[Number(selected)] ? Number(selected) : (nameIndex ?? null);
  const volBooks = vol ? index.layout.books.filter((b) => b.v === vol) : [];
  const scope = (book ? volBooks.find((b) => b.b === book)?.t : vol ? VOLUME_NAMES[vol] : undefined) ?? "All the scriptures";
  const rows = (): PeopleRow[] =>
    view.nodes.map((nd) => {
      const i = Number(nd.id);
      const n = names.nodes[i];
      return { id: i, label: view.label(i), kind: SINGULAR[n[1]], entry: n[2] === "all" ? "All volumes" : VOLUME_NAMES[n[2]], verses: nd.value };
    });

  // The selected node's companions, family line and verses.
  const companions =
    sel === null
      ? []
      : [...view.weights]
          .filter(([k]) => k.split(":").map(Number).includes(sel))
          .map(([k, w]) => [k.split(":").map(Number).find((x) => x !== sel)!, w] as const)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 12);
  const ancestors: number[] = [];
  if (sel !== null) {
    let cur = sel;
    const seen = new Set([sel]);
    while (view.parents.get(cur)?.length && ancestors.length < 25) {
      const [p] = view.parents.get(cur)![0];
      if (seen.has(p)) break;
      seen.add(p);
      ancestors.push(p);
      cur = p;
    }
  }
  const kids = sel === null ? [] : (view.children.get(sel) ?? []).map(([c]) => c);
  const selVerses = sel === null ? [] : (view.inScope[sel].length ? view.inScope[sel] : names.nodes[sel][3]);
  const PAGE = 10;
  const NameLink = ({ i }: { i: number }) => (
    <button onClick={() => set({ n: String(i) })} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
      {view.label(i)}
    </button>
  );

  return (
    <>
      <InsightHeader title="People & places">
        <p>
          Names found in the text itself, joined when they appear in the same verse. Bigger shapes appear more often; thicker lines appear together more. People who
          share a name are kept apart by volume, and the best-known Book of Mormon namesakes (the Nephis, Almas, Helamans, Moronis…) by where they appear.
        </p>
      </InsightHeader>

      <Filters summary={`${scope} · ${Math.min(size, view.total)} names`}>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Volume"
          value={vol || "all"}
          onChange={(v) => set({ vol: v, book: null, n: null })}
          options={[["all", "All"], ...Object.keys(VOLUME_NAMES).map((v) => [v, SHORT[v]] as [string, string])]}
        />
        {vol && (
          <select value={book} onChange={(e) => set({ book: e.target.value || null, n: null })} aria-label="Book" className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900">
            <option value="">Whole {VOLUME_NAMES[vol]}</option>
            {volBooks.map((b) => (
              <option key={b.b} value={b.b}>
                {b.t}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {KINDS.map((k) => (
          <label key={k.id} className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={kinds.has(k.id)}
              onChange={(e) => {
                const next = new Set(kinds);
                if (e.target.checked) next.add(k.id);
                else next.delete(k.id);
                const selKind = selected !== null ? data.data?.[0].nodes[Number(selected)]?.[1] : undefined;
                if (next.size) set({ kinds: [...next].join(","), n: selKind && !next.has(selKind) ? null : selected });
              }}
              className="accent-amber-600"
            />
            <Swatch kind={k.id} /> {k.label}
          </label>
        ))}
        <label className="ml-auto flex items-center gap-2 text-stone-600 dark:text-stone-400">
          Names shown
          <input type="range" min={20} max={150} step={10} value={size} onChange={(e) => setSize(Number(e.target.value))} className="accent-amber-600" />
          <span className="w-16 tabular-nums">
            {Math.min(size, view.total)} of {view.total}
          </span>
        </label>
      </div>
      </Filters>

      {byName && nameIndex === undefined && selected === null && (
        <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm dark:border-amber-900/50 dark:bg-amber-950/30">
          “{byName}” isn't among the names found here. It may be too rare, or the text may use it as an ordinary word.
        </p>
      )}
      <Exportable
        title="People & places"
        subtitle={scope}
        note="Bigger shapes: more verses name them. Lines join names found in the same verse; thicker lines, more verses together."
        csv={() => peopleCsv(rows(), view.weights, scope)}
        more={[{ label: "Download pairs spreadsheet", title: "People & places pairs", csv: () => pairsCsv(rows(), view.weights, scope) }]}
      >
        <ForceGraph nodes={view.nodes} links={view.links} selected={sel === null ? null : String(sel)} onSelect={(id) => set({ n: id, name: null })} label="Network of people and places" labelCount={Math.min(40, size)} />
      </Exportable>

      {sel !== null && (
        <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
              <Swatch kind={names.nodes[sel][1]} /> {view.label(sel)}
            </h2>
            <span className="text-sm text-stone-500">
              {SINGULAR[names.nodes[sel][1]]} · {names.nodes[sel][3].length.toLocaleString()} verses in all
              {names.nodes[sel][2] !== "all" ? ` · ${VOLUME_NAMES[names.nodes[sel][2]]}` : ""}
            </span>
          </div>

          {(ancestors.length > 0 || kids.length > 0) && (
            <div className="mb-4">
              <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-stone-500">Family line</h3>
              <p className="text-sm leading-relaxed">
                {ancestors.length > 0 && (
                  <>
                    {ancestors
                      .slice()
                      .reverse()
                      .map((a, k) => (
                        <span key={a}>
                          {k > 0 && <span className="mx-1 text-stone-400">→</span>}
                          <NameLink i={a} />
                        </span>
                      ))}
                    <span className="mx-1 text-stone-400">→</span>
                  </>
                )}
                <span className="font-semibold">{view.label(sel)}</span>
                {kids.length > 0 && (
                  <>
                    <span className="mx-1 text-stone-400">→</span>
                    {kids.map((c, k) => (
                      <span key={c}>
                        {k > 0 && ", "}
                        <NameLink i={c} />
                      </span>
                    ))}
                  </>
                )}
              </p>
              <p className="mt-1 text-xs text-stone-500">From “son of” and “begat” in the text. Where a name is shared, a link may join namesakes; check the verses.</p>
            </div>
          )}

          {companions.length > 0 && (
            <div className="mb-4">
              <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-stone-500">Most often with</h3>
              <ul className="flex flex-wrap gap-2 text-sm">
                {companions.map(([i, w]) => (
                  <li key={i}>
                    <button onClick={() => set({ n: String(i) })} className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-2.5 py-0.5 hover:border-amber-400 dark:border-stone-700">
                      <Swatch kind={names.nodes[i][1]} /> {view.label(i)} <span className="text-xs tabular-nums text-stone-500">{w}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-stone-500">
            Verses{view.inScope[sel].length ? (book ? ` in ${volBooks.find((b) => b.b === book)?.t}` : vol ? ` in the ${VOLUME_NAMES[vol]}` : "") : ""} ({selVerses.length.toLocaleString()})
          </h3>
          <VerseList index={index} ids={selVerses.slice(versePage * PAGE, versePage * PAGE + PAGE)} highlight={() => [names.nodes[sel][0].replace(/ \(.*$/, "")]} />
          {selVerses.length > PAGE && (
            <nav className="mt-2 flex items-center justify-between text-sm">
              <button disabled={versePage === 0} onClick={() => setVersePage(versePage - 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                ← Previous
              </button>
              <span className="text-stone-500">
                {versePage + 1} of {Math.ceil(selVerses.length / PAGE)}
              </span>
              <button disabled={(versePage + 1) * PAGE >= selVerses.length} onClick={() => setVersePage(versePage + 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                Next →
              </button>
            </nav>
          )}
          <p className="mt-3 text-xs text-stone-500">
            <Link to={nodePath(names, sel)} className="mr-3 font-medium text-amber-700 hover:underline dark:text-amber-400">
              Full entry for {view.label(sel)}
            </Link>
            <Link to={`/word/${encodeURIComponent(names.nodes[sel][0].replace(/ \(.*$/, "").toLowerCase())}`} className="hover:underline">
              Word page for “{names.nodes[sel][0].replace(/ \(.*$/, "")}”
            </Link>
          </p>
        </section>
      )}
      <Connections
        links={[
          ...(sel !== null && names.nodes[sel][1] === "person"
            ? [{ to: `/insights/web?w=${encodeURIComponent(baseName(names.nodes[sel][0]).toLowerCase())}`, label: `Word web for ${baseName(names.nodes[sel][0])}` }]
            : []),
          { to: "/insights/narrators", label: "Narrators" },
          { to: `/insights/conversations${vol ? `?vol=${vol}` : ""}`, label: "Who speaks to whom" },
          ...(vol === "bofm" || !vol ? [{ to: "/insights/timeline", label: "Book of Mormon timeline" }] : []),
          ...(book ? [{ to: `/insights/phrases?book=${vol}/${book}`, label: `Favorite phrases of ${volBooks.find((b) => b.b === book)?.t}` }] : []),
        ]}
      />
    </>
  );
}

const n2 = (v: string) => (v === "all" ? "across the scriptures" : VOLUME_NAMES[v]);

/** "Captain Moroni" -> "Moroni", "Nephi (son of Lehi)" -> "Nephi". */
const baseName = (label: string) => label.replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "");
