import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { loadQuotations, type Passage } from "../../lib/insights";
import { loadBook } from "../../lib/scriptures";
import { formatRef, loadVerseIndex, refPath, type VerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { Loading, Problem } from "../../ui";
import { Connections, InsightHeader, VolumeSwatch, VOLUME_NAMES } from "./InsightsHub";
import Exportable from "../../components/Exportable";

const W = 960, BASE = 330;

function rangeLabel(index: VerseIndex, a: number, b: number) {
  const r1 = index.ref(a), r2 = index.ref(b);
  if (a === b) return formatRef(r1);
  if (r1.book === r2.book && r1.chapter === r2.chapter) return `${formatRef(r1)}–${r2.verse}`;
  return `${formatRef(r1)} – ${r2.book === r1.book ? `${r2.chapter}:${r2.verse}` : formatRef(r2)}`;
}

function PassageTexts({ index, from, to }: { index: VerseIndex; from: number; to: number }) {
  const ids = Array.from({ length: Math.min(to - from + 1, 8) }, (_, k) => from + k);
  const texts = useAsync(async () => {
    const r = index.ref(from);
    const b = await loadBook(r.volume, r.book);
    return ids.map((id) => {
      const x = index.ref(id);
      return { id, ref: x, text: b.chapters[x.chapter - 1]?.verses[x.verse - 1] ?? "" };
    });
  }, [from, to]);
  return (
    <div className="space-y-1.5 font-scripture text-[0.95rem] leading-relaxed">
      {texts.data?.map((t) => (
        <p key={t.id}>
          <Link to={refPath(t.ref)} className="mr-1 align-super font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400">
            {t.ref.chapter}:{t.ref.verse}
          </Link>
          {t.text}
        </p>
      ))}
      {to - from + 1 > ids.length && <p className="font-sans text-xs text-stone-500">…and {to - from + 1 - ids.length} more verses</p>}
    </div>
  );
}

export default function QuotationsPage() {
  const [params, setParams] = useSearchParams();
  const data = useAsync(() => Promise.all([loadQuotations(), loadVerseIndex()]), []);
  const focus = params.get("book"); // "vol/book": only arcs touching it
  // "a:b" book indexes; anything malformed or out of range (a bad link) is ignored.
  const rawPair = params.get("pair");
  const bookCount = data.data?.[1].layout.books.length ?? 0;
  const pair = rawPair && /^\d+:\d+$/.test(rawPair) && rawPair.split(":").every((n) => Number(n) < bookCount) ? rawPair : null;
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const view = useMemo(() => {
    if (!data.data) return null;
    const [q, index] = data.data;
    const books = index.layout.books;
    const x = (i: number) => 20 + ((W - 40) * (i + 0.5)) / books.length;
    const focusIndex = focus ? books.findIndex((b) => `${b.v}/${b.b}` === focus) : -1;
    const pairs = q.pairs.filter(([a, b]) => focusIndex < 0 || a === focusIndex || b === focusIndex);
    const maxWords = Math.max(1, ...q.pairs.map((p) => p[2]));
    const volSpans = new Map<string, [number, number]>();
    books.forEach((b, i) => {
      const s = volSpans.get(b.v);
      volSpans.set(b.v, s ? [s[0], i] : [i, i]);
    });
    let passages: Passage[] = q.passages;
    if (pair) {
      const [a, b] = pair.split(":").map(Number);
      passages = passages.filter((p) => {
        const pa = index.ref(p[0]), pb = index.ref(p[2]);
        const ia = index.bookIndex(pa.volume, pa.book), ib = index.bookIndex(pb.volume, pb.book);
        return (ia === a && ib === b) || (ia === b && ib === a);
      });
    } else if (focusIndex >= 0) {
      passages = passages.filter((p) => {
        const pa = index.ref(p[0]), pb = index.ref(p[2]);
        return index.bookIndex(pa.volume, pa.book) === focusIndex || index.bookIndex(pb.volume, pb.book) === focusIndex;
      });
    }
    return { q, index, books, x, pairs, maxWords, volSpans: [...volSpans], passages: passages.slice(0, 60), all: passages, passageCount: passages.length };
  }, [data.data, focus, pair]);

  if (data.loading) return <Loading />;
  if (data.error || !view) return <Problem>This data couldn't be loaded. Run <code>npm run insights:build</code>.</Problem>;
  const { books, x, index } = view;
  const hovered = hover ? view.pairs.find(([a, b]) => `${a}:${b}` === hover) : null;
  const set = (patch: Record<string, string | null>) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries({ book: focus, pair, ...patch })) if (v) next[k] = v;
    setOpen(null);
    setParams(next, { replace: true });
  };

  return (
    <>
      <InsightHeader title="Shared passages">
        <p>
          Each arc joins two books that share a long passage word for word (at least 12 words running, allowing a word or two of difference). Thicker arcs share more.
          The arc takes the color of the later book, the one doing the quoting.
        </p>
      </InsightHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <select
          value={focus ?? ""}
          onChange={(e) => set({ book: e.target.value || null, pair: null })}
          aria-label="Show arcs for one book"
          className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
        >
          <option value="">All books</option>
          {Object.keys(VOLUME_NAMES).map((v) => (
            <optgroup key={v} label={VOLUME_NAMES[v]}>
              {books.filter((b) => b.v === v).map((b) => (
                <option key={b.b} value={`${b.v}/${b.b}`}>
                  {b.t}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {/* A fixed two-line height, so the chart doesn't jump as the readout changes length. */}
      <p className="mb-2 h-10 overflow-hidden text-sm leading-5 text-stone-500" aria-live="polite">
        {hovered ? (
          <>
            <span className="font-semibold text-stone-800 dark:text-stone-200">
              {books[hovered[0]].t} ↔ {books[hovered[1]].t}
            </span>
            : {hovered[2].toLocaleString()} shared words in {hovered[3]} passages
          </>
        ) : (
          `${view.q.total.toLocaleString()} shared passages between ${view.q.pairs.length} pairs of books. Hover an arc; select it to list its passages.`
        )}
      </p>

      <Exportable
        title="Shared passages"
        note="Arcs join books that share a passage of at least 12 words, word for word or nearly; thicker arcs share more."
        subtitle={pair ? `${books[Number(pair.split(":")[0])].t} and ${books[Number(pair.split(":")[1])].t}` : focus ? books.find((b) => `${b.v}/${b.b}` === focus)?.t : undefined}
        csv={() => ({
          header: ["Passage", "Shared with", "Shared words", "Opening words"],
          rows: view.all.map((p) => [rangeLabel(index, p[0], p[1]), rangeLabel(index, p[2], p[3]), p[4], p[5]]),
        })}
      >
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <svg viewBox={`0 0 ${W} ${BASE + 60}`} className="min-w-[640px]" role="img" aria-label="Arc diagram of passages shared between books">
          {view.pairs
            .slice()
            .reverse()
            .map(([a, b, words]) => {
              const x1 = x(a), x2 = x(b), r = (x2 - x1) / 2;
              const key = `${a}:${b}`;
              const lit = hover === key || pair === key;
              const faded = (hover || pair) && !lit;
              return (
                <path
                  key={key}
                  d={`M ${x1} ${BASE} A ${r} ${Math.min(r, BASE - 10)} 0 0 1 ${x2} ${BASE}`}
                  fill="none"
                  stroke={`var(--vol-${books[b].v})`}
                  strokeWidth={0.8 + 9 * Math.sqrt(words / view.maxWords)}
                  strokeOpacity={faded ? 0.08 : lit ? 0.95 : 0.45}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(key)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => set({ pair: pair === key ? null : key })}
                >
                  <title>{`${books[a].t} ↔ ${books[b].t}: ${words.toLocaleString()} shared words`}</title>
                </path>
              );
            })}
          {view.volSpans.map(([v, [s, e]]) => (
            <g key={v}>
              <rect x={x(s) - 4} y={BASE + 4} width={x(e) - x(s) + 8} height={6} rx={3} fill={`var(--vol-${v})`} />
              <text x={(x(s) + x(e)) / 2} y={BASE + 26} textAnchor="middle" className="fill-stone-600 font-sans text-[12px] font-semibold dark:fill-stone-300">
                {VOLUME_NAMES[v].replace("Doctrine and Covenants", "D&C").replace("Pearl of Great Price", "PGP")}
              </text>
            </g>
          ))}
          {hovered &&
            [hovered[0], hovered[1]].map((i) => (
              <text key={i} x={x(i)} y={BASE + 46} textAnchor="middle" className="fill-stone-800 font-sans text-[12px] font-bold dark:fill-stone-100">
                {books[i].t}
              </text>
            ))}
        </svg>
      </div>
      </Exportable>

      <section className="mt-6">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {pair ? `${books[Number(pair.split(":")[0])].t} and ${books[Number(pair.split(":")[1])].t}` : focus ? `Passages shared with ${books.find((b) => `${b.v}/${b.b}` === focus)?.t}` : "The longest shared passages"}
          </h2>
          {(pair || focus) && (
            <button onClick={() => set({ pair: null, book: null })} className="text-sm font-medium text-amber-700 hover:underline dark:text-amber-400">
              Show all
            </button>
          )}
        </div>
        <p className="mb-3 text-sm text-stone-500">
          {view.passageCount.toLocaleString()} passages{view.passageCount > view.passages.length ? `, longest ${view.passages.length} shown` : ""}. Open one to read both side by side.
        </p>
        <ol className="space-y-2">
          {view.passages.map((p, k) => {
            const ra = index.ref(p[0]), rb = index.ref(p[2]);
            return (
              <li key={k} className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
                <button onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k} className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-left">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <VolumeSwatch vol={ra.volume} /> {rangeLabel(index, p[0], p[1])}
                  </span>
                  <span className="text-stone-400">↔</span>
                  <span className="flex items-center gap-1.5 font-semibold">
                    <VolumeSwatch vol={rb.volume} /> {rangeLabel(index, p[2], p[3])}
                  </span>
                  <span className="ml-auto text-xs tabular-nums text-stone-500">{p[4].toLocaleString()} shared words</span>
                  <span className="w-full truncate text-sm italic text-stone-500">{p[5]}…</span>
                </button>
                {open === k && (
                  <div className="grid gap-4 border-t border-stone-100 px-4 py-3 md:grid-cols-2 dark:border-stone-800">
                    <PassageTexts index={index} from={p[0]} to={p[1]} />
                    <PassageTexts index={index} from={p[2]} to={p[3]} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
      <Connections
        links={
          pair
            ? [
                { to: `/insights/compare?a=${books[Number(pair.split(":")[0])].v}/${books[Number(pair.split(":")[0])].b}&b=${books[Number(pair.split(":")[1])].v}/${books[Number(pair.split(":")[1])].b}`, label: `Compare ${books[Number(pair.split(":")[0])].t} and ${books[Number(pair.split(":")[1])].t}` },
                { to: `/insights/phrases?book=${books[Number(pair.split(":")[1])].v}/${books[Number(pair.split(":")[1])].b}`, label: `Favorite phrases of ${books[Number(pair.split(":")[1])].t}` },
              ]
            : [
                { to: "/insights/compare?a=ot/isa&b=bofm/2-ne", label: "Compare Isaiah and 2 Nephi" },
                { to: "/insights/chiasmus", label: "Mirrored passages" },
              ]
        }
      />
    </>
  );
}
