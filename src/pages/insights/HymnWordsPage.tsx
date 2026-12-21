import { Link, useSearchParams } from "react-router";
import { loadHymnWords, type HymnWords } from "../../lib/hymns";
import { THEMES } from "../../lib/themes";
import { useAsync } from "../../lib/useAsync";
import Exportable from "../../components/Exportable";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES, VolumeSwatch } from "./InsightsHub";
import { HymnalKey, hymnalFill } from "./HymnScripturePage";

const NAMES: Record<string, string> = { lds: "Sacred Hymns (1912)", gh: "Gospel Hymns (1884)" };
const SOURCE = "Sacred Hymns and Spiritual Songs (1912) and Gospel Hymns Consolidated (1884), public domain; counted by Scriptorian";

/** The words each hymnal favors over the scriptures, and its themes beside each volume's. */
export default function HymnWordsPage() {
  const data = useAsync(loadHymnWords, []);
  if (data.loading) return <Loading />;
  if (data.error || !data.data) return <Problem>The hymn words couldn't be loaded. Check your connection and try again.</Problem>;
  return <View w={data.data} />;
}

function View({ w }: { w: HymnWords }) {
  const [params, setParams] = useSearchParams();
  const ids = Object.keys(w.books);
  const hymnal = ids.includes(params.get("hymnal") ?? "") ? params.get("hymnal")! : ids[0];
  const book = w.books[hymnal];
  const favs = book.favorites;
  const maxG = Math.max(1, ...favs.map((f) => f[3]));
  const rate = (n: number, total: number) => (10000 * n) / total;
  const fmt = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toFixed(1));

  // Theme table columns: both hymnals, then each volume.
  const cols = [
    ...ids.map((id) => ({ key: id, label: NAMES[id] ?? id, themes: w.books[id].themes, vol: undefined as string | undefined })),
    ...Object.keys(VOLUME_NAMES)
      .filter((v) => w.scripture.volumes[v])
      .map((v) => ({ key: v, label: VOLUME_NAMES[v], themes: w.scripture.volumes[v].themes, vol: v })),
  ];

  return (
    <>
      <InsightHeader title="Words of the hymns">
        <p>
          The words two old hymnals use far more than the scriptures do, and how often each speaks of faith, joy, sorrow, Christ and the other themes beside each volume of
          scripture. Tap a word to see where the scriptures use it.
        </p>
        <p>
          Favorite words are scored by log-likelihood against all the scriptures; only words the scriptures or Webster's 1828 know are kept, and verse's shortened spellings
          (o'er, 'tis) are left out. Themes use the same word families as the theme profiles.
        </p>
      </InsightHeader>
      <div className="mb-3">
        <Segmented label="Hymnal" value={hymnal} onChange={(v) => setParams(v === ids[0] ? {} : { hymnal: v }, { replace: true })} options={ids.map((id) => [id, NAMES[id] ?? id])} />
      </div>
      <p className="mb-4 text-sm text-stone-500">
        {book.hymns} hymns, {book.words.toLocaleString()} words. The {favs.length} words it favors most over the scriptures, sized by how strongly.
      </p>
      <Exportable
        title="Words of the hymns"
        subtitle={`${NAMES[hymnal] ?? hymnal}: words it favors over the scriptures`}
        note="Sized by log-likelihood against all the scriptures."
        source={SOURCE}
        csv={() => ({
          header: ["Hymnal", "Word", "Uses in hymnal", "Per 10,000 words (hymnal)", "Uses in scriptures", "Per 10,000 words (scriptures)", "Log-likelihood"],
          rows: ids.flatMap((id) =>
            w.books[id].favorites.map(([word, a, b, g]) => [NAMES[id] ?? id, word, a, rate(a, w.books[id].words).toFixed(1), b, rate(b, w.scripture.words).toFixed(2), g]),
          ),
        })}
      >
        <ul className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
          {favs.map(([word, a, b, g]) => (
            <li key={word}>
              <Link
                to={`/word/${encodeURIComponent(word)}`}
                title={`${fmt(rate(a, book.words))} per 10,000 words in the hymns; ${b ? `${fmt(rate(b, w.scripture.words))} in the scriptures (${b} uses)` : "never in the scriptures"}`}
                className="font-display text-stone-800 hover:text-amber-700 hover:underline dark:text-stone-200 dark:hover:text-amber-400"
                style={{ fontSize: `${0.85 + 1.3 * Math.sqrt(g / maxG)}rem` }}
              >
                {word}
              </Link>
              <span className="ml-0.5 text-xs tabular-nums text-stone-400">{a}</span>
            </li>
          ))}
        </ul>
      </Exportable>

      <section className="mt-8">
        <h2 className="font-display text-xl font-semibold">Themes: the hymns beside the scriptures</h2>
        <p className="mb-3 text-sm text-stone-600 dark:text-stone-400">Uses per 10,000 words. In each row the darkest cell is where the theme is strongest.</p>
        <Exportable
          title="Themes in the hymns and the scriptures"
          note="Uses of each theme's words per 10,000 words; darker is more, within each row."
          source={SOURCE}
          csv={() => ({ header: ["Theme", ...cols.map((c) => c.label)], rows: THEMES.map((t) => [t.label, ...cols.map((c) => c.themes[t.id] ?? 0)]) })}
        >
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white p-3 dark:border-stone-800 dark:bg-stone-900">
            <table className="w-full min-w-[36rem] border-separate border-spacing-0.5 text-sm">
              <thead>
                <tr className="text-xs text-stone-600 dark:text-stone-400">
                  <th className="text-left font-semibold">Theme</th>
                  {cols.map((c) => (
                    <th key={c.key} className="px-1 align-bottom font-semibold">
                      <span className="inline-flex items-center gap-1">
                        {c.vol ? <VolumeSwatch vol={c.vol} /> : <span aria-hidden className="inline-block h-2.5 w-4 rounded-sm" style={{ background: hymnalFill(c.key) }} />}
                        {c.label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {THEMES.map((t) => {
                  const max = Math.max(1, ...cols.map((c) => c.themes[t.id] ?? 0));
                  return (
                    <tr key={t.id}>
                      <th scope="row" className="pr-2 text-left font-medium" title={t.words.join(", ")}>
                        {t.label}
                      </th>
                      {cols.map((c) => {
                        const x = c.themes[t.id] ?? 0;
                        const f = x / max;
                        return (
                          <td
                            key={c.key}
                            className="rounded px-2 py-1.5 text-center tabular-nums"
                            style={{
                              background: `color-mix(in srgb, var(--heat-strong) ${Math.round(f * 100)}%, var(--heat-none))`,
                              color: f > 0.55 ? "var(--heat-ink)" : undefined,
                              fontWeight: f === 1 ? 700 : undefined,
                            }}
                          >
                            {fmt(x)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Exportable>
        <div className="mt-2">
          <HymnalKey ids={ids} />
        </div>
      </section>

      <Connections
        links={[
          { to: `/insights/hymns${hymnal === ids[0] ? "" : `?hymnal=${hymnal}`}`, label: "Scripture in the hymns" },
          { to: `/insights/web?w=${favs.slice(0, 5).map((f) => f[0]).join(",")}`, label: "These words in the scriptures, as a word web" },
          { to: "/insights/themes", label: "Theme profiles" },
        ]}
      />
    </>
  );
}
