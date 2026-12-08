import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadChiasmus } from "../../lib/insights";
import { loadBook } from "../../lib/scriptures";
import { formatRef, loadCorpus, loadVerseIndex, refPath, type VerseIndex } from "../../lib/stats";
import { isContentWord, tokenize } from "../../lib/textstats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, Segmented, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

/** Same light stemming as scripts/insights/chiasmus.mjs. */
const stem = (w: string) => w.replace(/(?:eth|est|ed|s)$/, "") || w;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The longest set of nested pairs (palindromic subsequence) where match(i, j) says units i and j mirror. */
function mirrored(n: number, match: (i: number, j: number) => boolean): [number, number][] {
  const dp = Array.from({ length: n }, () => new Int16Array(n));
  for (let len = 2; len <= n; len++)
    for (let i = 0; i + len - 1 < n; i++) {
      const j = i + len - 1;
      let best = Math.max(dp[i + 1][j], dp[i][j - 1]);
      if (match(i, j)) best = Math.max(best, (len > 2 ? dp[i + 1][j - 1] : 0) + 1);
      dp[i][j] = best;
    }
  const out: [number, number][] = [];
  let i = 0, j = n - 1;
  while (i < j) {
    if (match(i, j) && dp[i][j] === (j - i > 1 ? dp[i + 1][j - 1] : 0) + 1) out.push([i++, j--]);
    else if (dp[i][j] === dp[i + 1][j]) i++;
    else j--;
  }
  return out;
}

/** A verse with its mirrored words marked A, B, C… from the outside in. */
function MarkedVerse({ text, words }: { text: string; words: string[] }) {
  const level = new Map(words.map((w, k) => [stem(w), k]));
  const parts = text.split(/([A-Za-z]+(?:['’][A-Za-z]+)*)/);
  return (
    <p className="font-scripture text-lg leading-relaxed">
      {parts.map((p, i) => {
        const k = i % 2 ? level.get(stem(p.toLowerCase().replace(/['’]s$/, ""))) : undefined;
        return k === undefined ? (
          <span key={i}>{p}</span>
        ) : (
          <mark key={i} className="rounded-sm bg-amber-100 px-0.5 text-inherit dark:bg-amber-900/50">
            {p}
            <sup className="ml-0.5 font-sans text-[10px] font-bold text-amber-700 dark:text-amber-400">{LETTERS[k]}</sup>
          </mark>
        );
      })}
    </p>
  );
}

function SmallList({ index }: { index: VerseIndex }) {
  const data = useAsync(loadChiasmus, []);
  const [count, setCount] = useState(20);
  const shown = data.data?.small.slice(0, count) ?? [];
  // Texts keyed by verse id, so a render between the list arriving and its texts loading never
  // pairs a verse with a missing text.
  const texts = useAsync(async () => {
    const entries = await Promise.all(
      shown.map(async ([id, span]) => {
        const r = index.ref(id);
        const b = await loadBook(r.volume, r.book);
        return [id, Array.from({ length: span }, (_, k) => b.chapters[r.chapter - 1]?.verses[r.verse - 1 + k] ?? "").join(" ")] as const;
      }),
    );
    return new Map<number, string>(entries);
  }, [shown.length, data.data]);
  if (!data.data || !texts.data || shown.some(([id]) => !texts.data!.has(id))) return <Loading />;
  return (
    <>
      <div className="mb-3">
        <Exportable
          title="Mirrored wording within a verse"
          image={false}
          csv={() => ({ header: ["Verse", "Verses spanned", "Mirrored words (outside in)"], rows: data.data!.small.map(([id, span, words]) => [formatRef(index.ref(id)), span, words.join(" · ")]) })}
        />
      </div>
      <ol className="space-y-3">
        {shown.map(([id, span, words]) => {
          const r = index.ref(id);
          return (
            <li key={id} className="rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900">
              <MarkedVerse text={texts.data!.get(id)!} words={words} />
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <Link to={refPath(r)} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
                  {formatRef(r)}
                  {span > 1 ? `–${r.verse + span - 1}` : ""}
                </Link>
                <span className="text-xs text-stone-500">
                  {words.map((_, j) => LETTERS[j]).join(" ")} … {words.map((_, j) => `${LETTERS[words.length - 1 - j]}′`).join(" ")}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {count < data.data.small.length && (
        <button onClick={() => setCount(count + 20)} className="mt-3 rounded-full border border-stone-300 px-4 py-1.5 text-sm font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800">
          Show more
        </button>
      )}
    </>
  );
}

function MirrorMap({ index, volume, book, chapter }: { index: VerseIndex; volume: string; book: string; chapter: number }) {
  const data = useAsync(() => Promise.all([loadBook(volume, book), loadCorpus()]), [volume, book]);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const view = useMemo(() => {
    if (!data.data) return null;
    const [b, corpus] = data.data;
    const verses = b.chapters[chapter - 1]?.verses ?? [];
    const n = verses.length;
    // Uncommon words (fewer than 1,200 uses in all the scriptures) in at most four verses of the chapter.
    const sets = verses.map((t) => new Set(tokenize(t).filter(isContentWord).filter((w) => (corpus.counts[w] ?? 0) <= 1200).map(stem).filter((w) => w.length > 2)));
    const inChapter = new Map<string, number>();
    for (const s of sets) for (const w of s) inChapter.set(w, (inChapter.get(w) ?? 0) + 1);
    for (const s of sets) for (const w of [...s]) if ((inChapter.get(w) ?? 0) > 4) s.delete(w);
    const shared = (i: number, j: number) => [...sets[i]].filter((w) => sets[j].has(w));
    const cells: [number, number, string[]][] = [];
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      const s = shared(i, j);
      if (s.length) cells.push([i, j, s]);
    }
    const pairs = n > 2 ? mirrored(n, (i, j) => j - i >= 2 && shared(i, j).length > 0) : [];
    const onPath = new Set(pairs.map(([i, j]) => `${i}:${j}`));
    return { verses, n, cells, pairs, onPath, shared };
  }, [data.data, chapter]);

  if (!view) return <Loading />;
  if (view.n < 3) return <p className="text-stone-500">This chapter is too short for a mirror map.</p>;
  const size = Math.min(560, Math.max(240, view.n * 14));
  const cell = size / view.n;
  const title = `${index.layout.books[index.bookIndex(volume, book)]?.t ?? book} ${chapter}`;
  return (
    <Exportable
      title="Mirror map"
      subtitle={title}
      csv={() => ({ header: ["Level", "Verse", "Mirrors verse", "Shared words"], rows: view.pairs.map(([i, j], k) => [LETTERS[k] ?? k + 1, i + 1, j + 1, view.shared(i, j).join(" ")]) })}
    >
    <div className="grid items-start gap-5 lg:grid-cols-[auto_1fr]">
      <div>
        <svg width={size + 30} height={size + 30} role="img" aria-label={`Mirror map of ${title}`} className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
          <g transform="translate(26,4)">
            <line x1={0} y1={0} x2={size} y2={size} stroke="var(--color-stone-200)" />
            {view.cells.map(([i, j, words]) => {
              const path = view.onPath.has(`${i}:${j}`);
              return (
                <rect
                  key={`${i}:${j}`}
                  x={j * cell + 0.5}
                  y={i * cell + 0.5}
                  width={Math.max(cell - 1, 1.5)}
                  height={Math.max(cell - 1, 1.5)}
                  rx={1.5}
                  fill={path ? "var(--color-amber-600)" : "var(--color-stone-400)"}
                  opacity={path ? 1 : 0.55}
                  onMouseEnter={() => setHover([i, j])}
                  onMouseLeave={() => setHover(null)}
                >
                  <title>{`Verses ${i + 1} and ${j + 1}: ${words.join(", ")}`}</title>
                </rect>
              );
            })}
            {Array.from({ length: view.n }, (_, k) =>
              k === 0 || (k + 1) % 5 === 0 ? (
                <text key={k} x={-4} y={k * cell + cell / 2 + 3} textAnchor="end" className="fill-stone-500 text-[9px]">
                  {k + 1}
                </text>
              ) : null,
            )}
          </g>
        </svg>
        <p className="mt-2 max-w-sm text-xs text-stone-500" aria-live="polite">
          {hover ? `Verses ${hover[0] + 1} and ${hover[1] + 1} share: ${view.shared(hover[0], hover[1]).join(", ")}` : "Each dot: two verses (row and column) that share an uncommon word. A mirror shows as a line of dots running from the top right in toward the diagonal; the gold dots are the longest one."}
        </p>
      </div>
      <div>
        <h3 className="mb-2 font-semibold">
          {view.pairs.length} mirrored levels in {title}
        </h3>
        <ol className="space-y-1.5 text-sm">
          {view.pairs.map(([i, j], k) => (
            <li key={k} className="flex gap-2" style={{ paddingLeft: `${Math.min(k, 10) * 0.6}rem` }}>
              <span className="w-5 shrink-0 font-bold text-amber-700 dark:text-amber-400">{LETTERS[k] ?? "·"}</span>
              <span>
                <Link to={`/${volume}/${book}/${chapter}#v${i + 1}`} className="font-medium hover:underline">
                  v{i + 1}
                </Link>{" "}
                ↔{" "}
                <Link to={`/${volume}/${book}/${chapter}#v${j + 1}`} className="font-medium hover:underline">
                  v{j + 1}
                </Link>{" "}
                <span className="text-stone-500">
                  {view.shared(i, j)
                    .slice(0, 3)
                    .map((w, k) => (
                      <span key={w}>
                        {k > 0 && ", "}
                        <Link to={`/insights/web?w=${encodeURIComponent(w)}`} className="hover:text-amber-700 hover:underline dark:hover:text-amber-400" title={`Word web for “${w}”`}>
                          {w}
                        </Link>
                      </span>
                    ))}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
    </Exportable>
  );
}

export default function ChiasmusPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") ?? "map") as "map" | "verse" | "found";
  const target = (params.get("ch") ?? "bofm/alma/36").split("/");
  const [volume, book, chapterText] = target;
  const chapter = Number(chapterText) || 1;
  const index = useAsync(loadVerseIndex, []);
  const found = useAsync(loadChiasmus, []);

  if (index.loading) return <Loading />;
  if (index.error || !index.data) return <Problem>The verse index couldn't be loaded.</Problem>;
  const idx = index.data;
  const set = (patch: Record<string, string>) => setParams({ tab, ch: target.join("/"), ...patch }, { replace: true });
  const bookInfo = idx.layout.books[idx.bookIndex(volume, book)];

  return (
    <>
      <InsightHeader title="Mirrored passages">
        <p>
          Chiasmus is a pattern of ancient writing where ideas are given in one order and then repeated in reverse (A B C … C′ B′ A′), often with the most important
          idea at the turning point. These are candidates found by counting shared words, for you to read and weigh, not claims.
        </p>
      </InsightHeader>
      <div className="mb-5">
        <Segmented
          label="View"
          value={tab}
          onChange={(v) => set({ tab: v })}
          options={[
            ["map", "Mirror map"],
            ["verse", "Within a verse"],
            ["found", "Across verses"],
          ]}
        />
      </div>

      {tab === "map" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <select
              value={`${volume}/${book}`}
              onChange={(e) => set({ ch: `${e.target.value}/1` })}
              aria-label="Book"
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
            >
              {Object.keys(VOLUME_NAMES).map((v) => (
                <optgroup key={v} label={VOLUME_NAMES[v]}>
                  {idx.layout.books.filter((b) => b.v === v).map((b) => (
                    <option key={b.b} value={`${b.v}/${b.b}`}>
                      {b.t}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <label className="flex items-center gap-1.5">
              {volume === "dc" ? "Section" : "Chapter"}
              <input
                type="number"
                min={1}
                max={bookInfo?.c.length ?? 1}
                value={chapter}
                onChange={(e) => set({ ch: `${volume}/${book}/${Math.max(1, Math.min(Number(e.target.value) || 1, bookInfo?.c.length ?? 1))}` })}
                className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              />
            </label>
            <span className="text-stone-500">Try</span>
            {[
              ["bofm/alma/36", "Alma 36"],
              ["bofm/mosiah/3", "Mosiah 3"],
              ["ot/lev/24", "Leviticus 24"],
              ["nt/matt/7", "Matthew 7"],
            ].map(([ch, label]) => (
              <button key={ch} onClick={() => set({ ch })} className="rounded-full border border-stone-300 px-2.5 py-0.5 hover:border-amber-500 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-amber-900/30">
                {label}
              </button>
            ))}
          </div>
          <MirrorMap index={idx} volume={volume} book={book} chapter={chapter} />
          <Connections
            links={[
              { to: `/insights/theme-trail?book=${volume}/${book}`, label: `Themes across ${bookInfo?.t ?? "this book"}` },
              { to: `/insights/phrases?book=${volume}/${book}`, label: `Favorite phrases of ${bookInfo?.t ?? "this book"}` },
              { to: "/insights/quotations", label: "Shared passages" },
            ]}
          />
        </>
      )}

      {tab === "verse" && (
        <>
          <p className="mb-3 text-sm text-stone-500">Verses whose own wording mirrors itself, marked A, B, C… from the outside in. Strongest first.</p>
          <SmallList index={idx} />
          <Connections links={[{ to: "/insights/phrases", label: "Favorite phrases" }, { to: "/insights/questions", label: "Every question asked" }]} />
        </>
      )}

      {tab === "found" && (
        <>
          <p className="mb-3 text-sm text-stone-500">
            Chapters whose verses mirror each other far more than the same verses shuffled into random orders do. Open one to see its mirror map.
          </p>
          {!found.data ? (
            <Loading />
          ) : (
            <ol className="space-y-2">
              {found.data.big.map(([bi, ch, pairs]) => {
                const b = idx.layout.books[bi];
                const first = idx.ref(pairs[0][0]), last = idx.ref(pairs[0][1]);
                return (
                  <li key={`${bi}-${ch}`}>
                    <button
                      onClick={() => setParams({ tab: "map", ch: `${b.v}/${b.b}/${ch}` }, { replace: true })}
                      className="w-full rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-left hover:border-amber-400 dark:border-stone-800 dark:bg-stone-900"
                    >
                      <span className="font-semibold">
                        {b.t} {ch}:{first.verse}–{last.verse}
                      </span>
                      <span className="ml-2 text-sm text-stone-500">{pairs.length} levels</span>
                      <span className="block truncate text-sm text-stone-500">{pairs.map((p) => p[2]).join(" · ")}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </>
  );
}
