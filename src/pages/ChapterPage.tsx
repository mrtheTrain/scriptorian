import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router";
import { loadBook, loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, Loading, Problem } from "../ui";

export default function ChapterPage() {
  const { volume = "", book = "", chapter = "" } = useParams();
  const { hash } = useLocation();
  const n = Number(chapter);
  const lib = useAsync(loadLibrary, []);
  const { data, error, loading } = useAsync(() => loadBook(volume, book), [volume, book]);
  const vol = lib.data?.volumes.find((v) => v.id === volume);
  const ch = data?.chapters.find((c) => c.n === n);

  // Jump to a linked verse (#v7) once the text is on the page, otherwise start at the top.
  useEffect(() => {
    if (!ch) return;
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) target.scrollIntoView({ block: "center" });
    else window.scrollTo(0, 0);
  }, [ch, hash]);

  if (loading) return <Loading />;
  if (error || !data || !ch) return <Problem>That chapter wasn't found.</Problem>;

  const label = vol?.chapterLabel ?? "Chapter";
  const heading = data.chapters.length === 1 ? data.title : `${data.title} ${n}`;
  const prev = data.chapters.find((c) => c.n === n - 1);
  const next = data.chapters.find((c) => c.n === n + 1);

  return (
    <article>
      <Breadcrumbs
        items={[
          { label: vol?.title ?? volume, to: "/" },
          { label: data.title, to: `/${volume}/${book}` },
          { label: `${label} ${n}` },
        ]}
      />
      <h1 className="mb-6 font-scripture text-3xl font-semibold">{heading}</h1>
      <ol className="space-y-3 font-scripture text-lg leading-relaxed">
        {ch.verses.map((text, i) => (
          <li key={i} id={`v${i + 1}`} className="verse -mx-2 scroll-mt-20 px-2 py-0.5">
            <a href={`#v${i + 1}`} className="mr-1.5 align-super text-xs font-sans font-semibold text-amber-700 no-underline dark:text-amber-400">
              {i + 1}
            </a>
            {text}
          </li>
        ))}
      </ol>
      <nav className="mt-10 flex justify-between border-t border-stone-200 pt-4 text-sm dark:border-stone-800">
        {prev ? <Link to={`/${volume}/${book}/${prev.n}`} className="hover:underline">← {label} {prev.n}</Link> : <span />}
        {next ? <Link to={`/${volume}/${book}/${next.n}`} className="hover:underline">{label} {next.n} →</Link> : <span />}
      </nav>
    </article>
  );
}
