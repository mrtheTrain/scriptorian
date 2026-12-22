import { Link, useParams } from "react-router";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../ui";
import { BookSummaryBox } from "../components/Summaries";

export default function BookPage() {
  const { volume = "", book = "" } = useParams();
  const lib = useAsync(loadLibrary, []);
  const { data, error, loading } = useAsync(() => loadBook(volume, book), [volume, book]);
  const vol = lib.data?.volumes.find((v) => v.id === volume);

  if (loading) return <Loading />;
  if (error || !data) return <Problem>That book wasn't found.</Problem>;

  return (
    <>
      <Breadcrumbs items={[{ label: vol?.title ?? volume, to: "/" }, { label: data.title }]} />
      <PageTitle>{data.title}</PageTitle>
      <h1 className="mb-4 font-display text-3xl font-semibold">{data.title}</h1>
      <BookSummaryBox volume={volume} book={book} label={vol?.chapterLabel ?? "Chapter"} />
      <h2 className="mb-2 font-sans text-sm font-bold uppercase tracking-wide text-stone-500">{vol?.chapterLabel ?? "Chapter"}s</h2>
      <ul className="grid grid-cols-6 gap-2 sm:grid-cols-10">
        {data.chapters.map((c) => (
          <li key={c.n}>
            <Link
              to={`/${volume}/${book}/${c.n}`}
              className="block rounded-md border border-stone-200 bg-white py-2 text-center text-sm tabular-nums hover:border-amber-400 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-amber-600 dark:hover:bg-stone-800"
            >
              {c.n}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
