import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { lookup, normalizeWord, SOURCE } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";
import DictionaryEntry from "../components/DictionaryEntry";
import WordUses from "../components/WordUses";
import { AskLink } from "../components/ask/AskLink";
import { ConnectButton, YourConnections } from "../components/notebook/Gathering";
import { wordItem } from "../lib/notebook";
import { Loading, PageTitle, Problem } from "../ui";

export default function DictionaryPage() {
  const { word = "" } = useParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(word);
  const { data, error, loading } = useAsync(() => (word ? lookup(word) : Promise.resolve(null)), [word]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const w = normalizeWord(q);
    if (w) navigate(`/dictionary/${encodeURIComponent(w)}`);
  };

  return (
    <>
      <PageTitle>{word ? `${word}: Webster 1828` : "Webster's 1828 Dictionary"}</PageTitle>
      <h1 className="mb-1 font-display text-3xl font-semibold">Webster's 1828 Dictionary</h1>
      <p className="mb-5 text-sm text-stone-500">
        {SOURCE.author}, <cite>{SOURCE.title}</cite> ({SOURCE.year}). The English of Joseph Smith's day.
      </p>
      <form onSubmit={submit} className="mb-8 flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Look up a word"
          aria-label="Word"
          autoCapitalize="none"
          className="min-w-0 flex-1 rounded-md border border-stone-300 bg-white px-3 py-2 dark:border-stone-700 dark:bg-stone-900"
        />
        <button className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-300">
          Look up
        </button>
      </form>
      {!word && (
        <p className="mb-8 text-stone-600 dark:text-stone-400">
          Or meet some old words in their verses, and guess what they meant:{" "}
          <Link to="/play/dive" className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            Dictionary Dive
          </Link>
          .
        </p>
      )}
      {loading && word && <Loading />}
      {error && <Problem>The dictionary couldn't be loaded.</Problem>}
      {data && <WordUses word={data.word} />}
      {data && data.entries.length > 0 && (
        <div className="mb-6 space-y-6">
          <div className="flex flex-wrap gap-2">
            <ConnectButton item={wordItem(data.word)} name={`“${data.word}”`} />
            <AskLink item={wordItem(data.word)} name={`“${data.word}”`} />
          </div>
          <YourConnections item={wordItem(data.word)} />
        </div>
      )}
      {data && data.entries.length === 0 && (
        <p className="text-stone-600 dark:text-stone-400">
          No entry for “{data.word}”. If it's a name, try{" "}
          <Link to={`/names/${encodeURIComponent(data.word.charAt(0).toUpperCase() + data.word.slice(1))}`} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
            People & places
          </Link>
          .
        </p>
      )}
      {data && data.entries.length > 0 && (
        <div className="space-y-8">
          {data.key !== data.word && (
            <p className="text-sm text-stone-500">
              “{data.word}” → <span className="font-medium">{data.key}</span>
            </p>
          )}
          {data.entries.map((e, i) => (
            <DictionaryEntry key={i} entry={e} />
          ))}
        </div>
      )}
      <p className="mt-8 text-sm text-stone-500">
        Webster rarely defines names. For the people and places of the scriptures, see{" "}
        <Link to="/names" className="font-medium text-amber-700 hover:underline dark:text-amber-400">
          People & places
        </Link>
        .
      </p>
      <p className="mt-4 border-t border-stone-200 pt-4 text-xs text-stone-500 dark:border-stone-800">
        Text recognized from the{" "}
        <a href={SOURCE.scan} className="underline hover:text-stone-700 dark:hover:text-stone-300" target="_blank" rel="noreferrer">
          University of California's scan
        </a>{" "}
        of the 1828 edition (public domain), with common recognition errors corrected. Some errors remain.
      </p>
    </>
  );
}
