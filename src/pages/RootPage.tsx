import { useParams } from "react-router";
import { LexEntryView } from "../components/OriginalWords";
import VerseList from "../components/VerseList";
import { AskLink } from "../components/ask/AskLink";
import { ConnectButton, YourConnections } from "../components/notebook/Gathering";
import { rootItem } from "../lib/notebook";
import { isHebrew, loadUses, parseStrong, STEPBIBLE, strongLabel } from "../lib/originals";
import { loadVerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";
import { PageTitle, Problem } from "../ui";

const SHOWN = 150;

/** One Hebrew or Greek word (Strong's number): its lexicon entry, where it is used by book, and the verses. */
export default function RootPage() {
  const strong = parseStrong(useParams().strong ?? "");
  const { data, loading, error } = useAsync(async () => {
    if (!strong) return null;
    const [ids, index] = await Promise.all([loadUses(strong), loadVerseIndex()]);
    const byBook = new Map<string, number>();
    for (const id of ids) {
      const r = index.ref(id);
      byBook.set(r.title, (byBook.get(r.title) ?? 0) + 1);
    }
    return { ids, index, byBook: [...byBook].sort((a, b) => b[1] - a[1]) };
  }, [strong]);

  if (!strong) return <Problem>That isn't a Strong's number. Try one like H157 or G25.</Problem>;
  if (loading) return <p className="text-stone-500">Loading {strongLabel(strong)}…</p>;
  if (error || !data || !data.ids.length) return <Problem>No verses use {strongLabel(strong)}.</Problem>;
  const max = data.byBook[0][1];

  return (
    <div>
      <PageTitle>{`${isHebrew(strong) ? "Hebrew" : "Greek"} word ${strongLabel(strong)}`}</PageTitle>
      <p className="text-sm text-stone-500">{isHebrew(strong) ? "Hebrew" : "Greek"} word · {strongLabel(strong)}</p>
      <div className="mt-2 rounded-xl border border-stone-200 p-4 dark:border-stone-700">
        <LexEntryView strong={strong} link={false} />
      </div>
      <div className="mt-3 space-y-6">
        <div className="flex flex-wrap gap-2">
          <ConnectButton item={rootItem(strong)} name={strongLabel(strong)} />
          <AskLink item={rootItem(strong)} name={strongLabel(strong)} />
        </div>
        <YourConnections item={rootItem(strong)} />
      </div>
      <h2 className="mt-6 font-display text-xl font-semibold">
        In {data.ids.length.toLocaleString()} {data.ids.length === 1 ? "verse" : "verses"}
      </h2>
      <ol className="mt-2 space-y-1 text-sm" aria-label="Verses by book">
        {data.byBook.slice(0, 12).map(([book, n]) => (
          <li key={book} className="flex items-center gap-2">
            <span className="w-32 shrink-0 truncate">{book}</span>
            <span className="h-2.5 rounded-full bg-amber-600 dark:bg-amber-500" style={{ width: `${Math.max(2, (n / max) * 60)}%` }} aria-hidden />
            <span className="text-stone-600 dark:text-stone-400">{n}</span>
          </li>
        ))}
      </ol>
      {data.byBook.length > 12 && <p className="mt-1 text-xs text-stone-500">and {data.byBook.length - 12} more books</p>}
      <h2 className="mt-6 font-display text-xl font-semibold">Verses</h2>
      {data.ids.length > SHOWN && <p className="text-sm text-stone-500">The first {SHOWN}, in order.</p>}
      <VerseList index={data.index} ids={data.ids.slice(0, SHOWN)} highlight={() => []} />
      <p className="mt-4 text-xs text-stone-500">
        Tagged text and lexicon:{" "}
        <a href={STEPBIBLE.url} target="_blank" rel="noreferrer" className="underline">
          {STEPBIBLE.credit}
        </a>
        .
      </p>
    </div>
  );
}
