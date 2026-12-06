import { Link } from "react-router";
import { loadLibrary } from "../lib/scriptures";
import { useAsync } from "../lib/useAsync";
import { TAGLINE } from "../lib/brand";
import { Loading, Problem } from "../ui";

export default function Home() {
  const { data, error, loading } = useAsync(loadLibrary, []);

  return (
    <>
      <p className="mb-8 text-lg text-stone-600 dark:text-stone-400">{TAGLINE}</p>
      {loading && <Loading />}
      {error && (
        <Problem>
          <p className="font-medium">The scripture text isn't built yet.</p>
          <p className="mt-1 text-sm">
            Run <code>npm run data:fetch</code> and then <code>npm run data:build</code>, and reload.
          </p>
        </Problem>
      )}
      <div className="space-y-8">
        {data?.volumes.map((vol) => (
          <section key={vol.id}>
            <h2 className="mb-3 font-scripture text-2xl font-semibold">{vol.title}</h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {vol.books.map((b) => (
                <li key={b.id}>
                  <Link
                    to={b.chapters === 1 ? `/${vol.id}/${b.id}/1` : `/${vol.id}/${b.id}`}
                    className="block rounded-md border border-stone-200 bg-white px-3 py-2 text-sm hover:border-amber-400 hover:bg-amber-50 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-amber-600 dark:hover:bg-stone-800"
                  >
                    {b.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
