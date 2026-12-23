import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { loadNames, type NameKind, type NamesData } from "../lib/insights";
import { formatRef, loadVerseIndex, refPath, type VerseIndex } from "../lib/stats";
import { baseName, findName, fullNamesWith, KIND_LABEL, nameFacts, nameInText, namesakes, nameWord, nodePath, type Relative, unsettled } from "../lib/names";
import { lookupEaston } from "../lib/easton";
import { useAsync } from "../lib/useAsync";
import VerseList from "../components/VerseList";
import EastonArticle from "../components/EastonArticle";
import { AskLink } from "../components/ask/AskLink";
import { ConnectButton, YourConnections } from "../components/notebook/Gathering";
import { nameItem } from "../lib/notebook";
import NameSwatch from "../components/NameSwatch";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../ui";
import { Connections, VOLUME_NAMES } from "./insights/InsightsHub";

/** People, places and peoples of the scriptures: an index at /names, an entry at /names/:name. */
export default function NamePage() {
  const { name } = useParams();
  const [params] = useSearchParams();
  const data = useAsync(() => Promise.all([loadNames(), loadVerseIndex()]), []);
  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <Problem>The names couldn't be loaded.</Problem>;
  const [names, index] = data.data;
  if (!name) return <NameIndex names={names} index={index} />;
  const i = findName(names, name, params.get("v"));
  if (i === null) {
    const full = fullNamesWith(names, name);
    return (
      <>
        <Breadcrumbs items={[{ label: "Names", to: "/names" }, { label: name }]} />
        <PageTitle>{name}</PageTitle>
        <h1 className="mb-3 font-display text-3xl font-semibold">{name}</h1>
        <p className="text-stone-600 dark:text-stone-400">
          {full.length > 0 ? `Several people in the text are named ${name}.` : `“${name}” isn't among the names found in the text. It may be too rare, or the scriptures may use it as an ordinary word.`}{" "}
          <Link to="/names" className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            Browse all names
          </Link>
          .
        </p>
        {full.length > 0 && (
          <ul className="mt-3 space-y-1">
            {full.map((k) => (
              <li key={k}>
                <NameLink names={names} i={k} /> <span className="text-xs tabular-nums text-stone-500">{names.nodes[k][3].length}</span>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }
  return <NameEntry key={i} names={names} index={index} i={i} />;
}

function NameLink({ names, i }: { names: NamesData; i: number }) {
  return (
    <Link to={nodePath(names, i)} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
      {names.nodes[i][0]}
    </Link>
  );
}

function RelativeList({ title, list, names, index }: { title: string; list: Relative[]; names: NamesData; index: VerseIndex }) {
  if (!list.length) return null;
  return (
    <div>
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">{title}</h3>
      <ul className="mt-1 space-y-0.5 text-sm">
        {list.map((r) => (
          <li key={r.node}>
            <NameLink names={names} i={r.node} />{" "}
            <Link to={refPath(index.ref(r.verse))} className="text-xs text-stone-500 hover:underline">
              ({formatRef(index.ref(r.verse))})
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PAGE = 10;

function NameEntry({ names, index, i }: { names: NamesData; index: VerseIndex; i: number }) {
  const [label, kind, volume, verses] = names.nodes[i];
  const base = baseName(label);
  const word = nameWord(names.nodes[i]);
  const highlight = (_: number, text: string) => nameInText(label, text);
  const facts = useMemo(() => nameFacts(names, index, i), [names, index, i]);
  const easton = useAsync(() => (facts.inBible ? lookupEaston(base) : Promise.resolve([])), [base, facts.inBible]);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => [...verses].sort((a, b) => a - b), [verses]);
  const others = namesakes(names, i);
  const alone = unsettled(names, i);
  const sharedLabel = names.nodes.some((n, k) => k !== i && n[0] === label);
  const books = index.layout.books;
  const maxBook = Math.max(...facts.byBook.map(([, n]) => n));
  const volumes = [...new Set(facts.byBook.map(([b]) => books[b].v))];
  const first = sorted[0];

  return (
    <>
      <Breadcrumbs items={[{ label: "Names", to: "/names" }, { label }]} />
      <PageTitle>{label}</PageTitle>
      <h1 className="flex items-center gap-2.5 font-display text-3xl font-semibold">
        <NameSwatch kind={kind} /> {label}
        {sharedLabel && volume !== "all" && <span className="text-lg font-normal text-stone-500">· {VOLUME_NAMES[volume]}</span>}
      </h1>
      <p className="mt-1 text-sm text-stone-500">
        {KIND_LABEL[kind]} · {verses.length.toLocaleString()} {verses.length === 1 ? "verse" : "verses"} · {volumes.map((v) => VOLUME_NAMES[v]).join(", ")}
        {volume !== "all" && others.length > 0 && " · one of several by this name"}
      </p>
      <div className="mt-2 mb-6 flex flex-wrap gap-2 empty:hidden">
        <ConnectButton item={nameItem(nodePath(names, i))} name={label} />
        <AskLink item={nameItem(nodePath(names, i))} name={label} />
      </div>

      <div className="space-y-6">
        <YourConnections item={nameItem(nodePath(names, i))} />
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">First mentioned</h2>
          <VerseList index={index} ids={[first]} highlight={highlight} />
        </section>

        {(facts.parents.length > 0 || facts.children.length > 0 || facts.siblings.length > 0) && (
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold">Family</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <RelativeList title="Parents" list={facts.parents} names={names} index={index} />
              <RelativeList title="Brothers and sisters" list={facts.siblings} names={names} index={index} />
              <RelativeList title="Children" list={facts.children} names={names} index={index} />
            </div>
            <p className="mt-2 text-xs text-stone-500">Found where the text says “son of”, “daughter of” or “begat”; each link shows its verse. Where people share a name, a link may join namesakes, so check the verse.</p>
          </section>
        )}

        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">Where the name appears</h2>
          <ul className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
            {facts.byBook.map(([b, n]) => (
              <li key={b} className="flex items-center gap-3">
                <Link to={`/word/${encodeURIComponent(word.toLowerCase())}?in=${books[b].v}/${books[b].b}`} className="w-32 shrink-0 truncate hover:underline">
                  {books[b].t}
                </Link>
                <span className="h-2.5 rounded-full" style={{ width: `${Math.max(2, (45 * n) / maxBook)}%`, background: `var(--vol-${books[b].v})` }} aria-hidden />
                <span className="tabular-nums text-stone-500">{n}</span>
              </li>
            ))}
          </ul>
        </section>

        {facts.companions.length > 0 && (
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold">Most often mentioned with</h2>
            <ul className="flex flex-wrap gap-2 text-sm">
              {facts.companions.map(([k, n]) => (
                <li key={k}>
                  <Link to={nodePath(names, k)} className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-2.5 py-0.5 hover:border-amber-400 dark:border-stone-700">
                    <NameSwatch kind={names.nodes[k][1]} /> {names.nodes[k][0]} <span className="text-xs tabular-nums text-stone-500">{n}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-stone-500">Numbers are verses naming both.</p>
          </section>
        )}

        {easton.data && easton.data.length > 0 && <EastonArticle entries={easton.data} compact />}

        <section>
          <h2 className="mb-2 font-display text-lg font-semibold">Every verse ({sorted.length.toLocaleString()})</h2>
          <VerseList index={index} ids={sorted.slice(page * PAGE, page * PAGE + PAGE)} highlight={highlight} />
          {sorted.length > PAGE && (
            <nav className="mt-2 flex items-center justify-between text-sm">
              <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                ← Previous
              </button>
              <span className="text-stone-500">
                {page + 1} of {Math.ceil(sorted.length / PAGE)}
              </span>
              <button disabled={(page + 1) * PAGE >= sorted.length} onClick={() => setPage(page + 1)} className="rounded-full px-3 py-1 hover:bg-stone-100 disabled:opacity-40 dark:hover:bg-stone-800">
                Next →
              </button>
            </nav>
          )}
          {alone.map((k) => (
            <p key={k} className="mt-2 text-sm text-stone-500">
              Where a verse says only “{names.nodes[k][0]}” and its section doesn't settle who is meant, it is under <NameLink names={names} i={k} />.
            </p>
          ))}
        </section>

        {others.length > 0 && (
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold">Others named {base}</h2>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {others.map((k) => (
                <li key={k}>
                  <NameLink names={names} i={k} /> <span className="text-xs text-stone-500">({names.nodes[k][2] === "all" ? "several volumes" : VOLUME_NAMES[names.nodes[k][2]]})</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <p className="mt-8 text-xs text-stone-500">Everything above the Easton article comes from the scripture text itself: the verses that name {base}, and what they say.</p>
      <Connections
        links={[
          { to: `/insights/people?vol=${volume === "all" ? "all" : volume}&n=${i}`, label: "People & places network" },
          { to: `/word/${encodeURIComponent(word.toLowerCase())}`, label: `Word page for “${word}”` },
          ...(kind === "person" ? [{ to: `/insights/web?w=${encodeURIComponent(word.toLowerCase())}`, label: `Word web for ${word}` }] : []),
        ]}
      />
    </>
  );
}

const KINDS: [NameKind | "", string][] = [
  ["", "All"],
  ["person", "People"],
  ["place", "Places"],
  ["people", "Peoples & nations"],
];

function NameIndex({ names, index }: { names: NamesData; index: VerseIndex }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<NameKind | "">("");
  const [vol, setVol] = useState("");
  const navigate = useNavigate();
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // By the verses themselves: a full name's entry can span the Doctrine and Covenants and the Pearl of Great Price.
    const inVolume = (n: NamesData["nodes"][number]) => n[2] === vol || n[3].some((id) => index.ref(id).volume === vol);
    return names.nodes
      .map((n, i) => ({ n, i }))
      .filter(({ n }) => (!kind || n[1] === kind) && (!vol || inVolume(n)) && (!needle || n[0].toLowerCase().includes(needle)))
      .sort((a, b) => (needle ? Number(!a.n[0].toLowerCase().startsWith(needle)) - Number(!b.n[0].toLowerCase().startsWith(needle)) : 0) || b.n[3].length - a.n[3].length);
  }, [names, index, q, kind, vol]);
  const shown = list.slice(0, 120);

  return (
    <>
      <PageTitle>People &amp; places</PageTitle>
      <h1 className="mb-1 font-display text-3xl font-semibold">People & places</h1>
      <p className="mb-5 text-sm text-stone-500">
        {names.nodes.length.toLocaleString()} names found in the scriptures themselves, each with its verses, family and companions. Bible names add Easton's Bible Dictionary (1893).
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (shown[0]) navigate(nodePath(names, shown[0].i));
        }}
        className="mb-3"
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a name" aria-label="Find a name" className="w-full rounded-md border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900" />
      </form>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <select value={kind} onChange={(e) => setKind(e.target.value as NameKind | "")} aria-label="Kind" className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900">
          {KINDS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select value={vol} onChange={(e) => setVol(e.target.value)} aria-label="Volume" className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900">
          <option value="">All volumes</option>
          {Object.entries(VOLUME_NAMES).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span className="self-center text-stone-500">{list.length.toLocaleString()} names</span>
      </div>
      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {shown.map(({ n, i }) => (
          <li key={i} className="flex items-center gap-2">
            <NameSwatch kind={n[1]} />
            <Link to={nodePath(names, i)} className="hover:underline">
              {n[0]}
            </Link>
            {n[2] !== "all" && !vol && names.nodes.some((m, k) => k !== i && m[0] === n[0]) && <span className="text-xs text-stone-500">{VOLUME_NAMES[n[2]]}</span>}
            <span className="text-xs tabular-nums text-stone-500">{n[3].length}</span>
          </li>
        ))}
      </ul>
      {list.length > shown.length && <p className="mt-3 text-sm text-stone-500">Showing the {shown.length} most mentioned. Type to find others.</p>}
    </>
  );
}
