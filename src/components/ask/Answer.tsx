import { useState } from "react";
import { Link } from "react-router";
import { BookA, Check, ChevronRight, Copy, Languages, UserRound, Waypoints } from "lucide-react";
import { blocks, citedItems, citeExists, normalize, segments, type Cite } from "../../lib/ask";
import type { Group, Sources } from "../../lib/askSources";
import type { Exchange } from "../../lib/conversation";
import { gather } from "../../lib/drafts";
import { itemLabel, itemPath, MAX_ITEMS, parseItem, sameItem } from "../../lib/notebook";
import { STEPBIBLE } from "../../lib/originals";
import { formatRef, type VerseIndex } from "../../lib/stats";

const chip =
  "mx-0.5 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 text-[0.8em] font-semibold whitespace-nowrap text-amber-900 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-100 dark:hover:bg-amber-900/70";

/** Verse texts by reference, to show under the pointer. */
type Texts = Map<string, string>;

function CiteLink({ cite, index, texts }: { cite: Cite; index: VerseIndex; texts?: Texts }) {
  if (!citeExists(index, cite)) return null;
  const id = index.id(cite.volume, cite.book, cite.chapter, cite.verse);
  const label = formatRef(index.ref(id)) + (cite.end ? `–${cite.end}` : "");
  return (
    <Link to={`/${cite.volume}/${cite.book}/${cite.chapter}#v${cite.verse}`} state={{ from: "ask" }} data-from="ask" title={texts?.get(`${cite.volume}.${cite.book}.${cite.chapter}.${cite.verse}`)} className={chip}>
      {label}
    </Link>
  );
}

/** Where a cited word, root or name is explained: a word's 1828 definition, since that is what the answer drew on. */
const factPath = (item: string) => (item.startsWith("word:") ? `/dictionary/${encodeURIComponent(item.slice(5))}` : itemPath(item));
const FACT = { word: [BookA, "1828 definition"], root: [Languages, "Hebrew or Greek word"], name: [UserRound, "Name"] } as const;

function ItemLink({ item }: { item: string }) {
  const kind = parseItem(item)?.kind;
  if (!kind || kind === "verse") return null;
  const [Icon, what] = FACT[kind];
  return (
    <Link to={factPath(item)} state={{ from: "ask" }} data-from="ask" aria-label={`${what}: ${itemLabel(item)}`} title={what} className={chip}>
      <Icon aria-hidden className="size-3" />
      {itemLabel(item)}
    </Link>
  );
}

function Rich({ text, index, quotes, texts }: { text: string; index: VerseIndex; quotes?: Map<string, boolean>; texts?: Texts }) {
  return (
    <>
      {segments(text).map((s, i) => {
        if ("text" in s) return <span key={i}>{s.text}</span>;
        if ("item" in s) return <ItemLink key={i} item={s.item} />;
        if ("cites" in s) return s.cites.map((c, j) => <CiteLink key={`${i}.${j}`} cite={c} index={index} texts={texts} />);
        const ok = quotes?.get(normalize(s.quote));
        return ok === false ? (
          <span key={i} className="underline decoration-stone-400 decoration-dotted underline-offset-4" title="Not word for word in what it was given: read this as a paraphrase">
            {s.quote}
          </span>
        ) : (
          <q key={i} className="font-scripture">
            {s.quote}
          </q>
        );
      })}
    </>
  );
}

/** An answer's words, with its citations as links and any inexact quotation marked. */
export function Answer({ ex, index }: { ex: Omit<Exchange, "id">; index: VerseIndex }) {
  // While it arrives, a citation shows once it is whole.
  const whole = ex.done && !ex.stopped ? ex.answer : ex.answer.replace(/\s*\[[^\]]*$/, "");
  const parts = blocks(whole);
  const texts: Texts | undefined = ex.sources && new Map(ex.sources.groups.flatMap((g) => g.passages.map((p) => [p.ref, p.text])));
  return (
    <div className="space-y-2 leading-relaxed">
      {parts.map((b, i) =>
        "p" in b ? (
          <p key={i}>
            <Rich text={b.p} index={index} quotes={ex.quotes} texts={texts} />
          </p>
        ) : (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.list.map((item, j) => (
              <li key={j}>
                <Rich text={item} index={index} quotes={ex.quotes} texts={texts} />
              </li>
            ))}
          </ul>
        ),
      )}
      {!ex.done && !ex.answer && <p className="text-stone-500">{ex.sources ? "Reading the verses…" : "Finding verses, words and names…"}</p>}
      {ex.stopped && <p className="text-sm text-stone-500">Stopped{ex.answer ? " part way" : ""}.</p>}
      {ex.error && (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {ex.error}
        </p>
      )}
      {ex.done && ex.quotes && [...ex.quotes.values()].includes(false) && (
        <p className="text-xs text-stone-500">Dotted underlines mark words that aren't a word-for-word quotation of what the companion was given.</p>
      )}
    </div>
  );
}

const small = "inline-flex items-center gap-1 rounded-full border border-stone-300 px-2.5 py-1 text-xs font-semibold hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800";
const icon = "size-3.5 text-amber-700 dark:text-amber-400";

/** What to do with a finished answer: gather what it cites into a connection, or copy it. */
export function AnswerActions({ ex, about, index, onConnect }: { ex: Exchange; /** What was asked about, as the notebook keeps it. */ about: string | null; index: VerseIndex; onConnect: () => void }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const [full, setFull] = useState(false);
  const cited = citedItems(ex.answer);
  // The verse asked about comes first; an answer that cites it as part of a longer passage doesn't add it twice.
  const items = [...(about ? [about] : []), ...cited.filter((i) => !about || !sameItem(i, about))].slice(0, MAX_ITEMS);
  const copy = async () => {
    const text = ex.answer.replace(/\[([^[\]\n]{3,400})\]/g, (all) => {
      const s = segments(all).flatMap((x) => ("item" in x ? [itemLabel(x.item)] : "cites" in x ? x.cites.map((c) => itemLabel(`verse:${c.volume}.${c.book}.${c.chapter}.${c.verse}${c.end ? `-${c.end}` : ""}`, index)) : []));
      return s.length ? `(${s.join("; ")})` : all;
    });
    await navigator.clipboard.writeText(`${ex.question}\n\n${text}\n\nAnswered by Scriptorian's study companion (AI). Check it against the verses.`).then(
      () => setCopied("yes"),
      () => setCopied("no"),
    );
    setTimeout(() => setCopied(null), 2500);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.length > 1 && (
        <button
          onClick={() => {
            if (gather(items)) onConnect();
            else setFull(true);
          }}
          className={small}
        >
          <Waypoints aria-hidden className={icon} /> Connect these {items.length}
        </button>
      )}
      <button onClick={copy} className={small}>
        {copied === "yes" ? <Check aria-hidden className={icon} /> : <Copy aria-hidden className={icon} />}
        <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Couldn't copy" : "Copy"}</span>
      </button>
      {full && (
        <p role="alert" className="text-xs text-stone-600 dark:text-stone-400">
          The connection you're gathering has no room for these. Finish it first, then try again.
        </p>
      )}
    </div>
  );
}

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;

function Verses({ group, index }: { group: Group; index: VerseIndex }) {
  return (
    <p className="leading-relaxed">
      {group.passages.map((p) => {
        const [volume, book, chapter, verse] = p.ref.split(".");
        return <CiteLink key={p.ref} cite={{ volume, book, chapter: Number(chapter), verse: Number(verse) }} index={index} texts={new Map([[p.ref, p.text]])} />;
      })}
    </p>
  );
}

/** Everything the companion was given for an answer and why, used or not: a trail of its own to follow. */
export function LookedAt({ sources, index }: { sources: Sources; index: VerseIndex }) {
  const here = sources.groups.find((g) => g.kind === "here");
  const others = sources.groups.filter((g) => g !== here);
  const cited = sources.facts.filter((f) => f.item);
  const patterns = sources.facts.filter((f) => !f.item);
  const counts = [
    ...(here ? [`${n(here.passages.length, "verse")} here`] : []),
    ...(others.length ? [`${n(others.reduce((a, g) => a + g.passages.length, 0), "verse")}${here ? " from elsewhere" : ""}`] : []),
    ...(cited.length ? [cited.length === 1 ? "1 definition or name" : `${cited.length} definitions and names`] : []),
  ];
  return (
    <details className="group text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded text-stone-500 select-none hover:text-stone-700 dark:hover:text-stone-300 [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-90" />
        What it looked at: {counts.join(", ")}
      </summary>
      <div className="mt-2 space-y-3 border-l-2 border-stone-200 pl-3 dark:border-stone-700">
        {others.map((g) => (
          <div key={g.why}>
            <h4 className="font-sans text-xs font-semibold text-stone-500">{g.why}</h4>
            <Verses group={g} index={index} />
          </div>
        ))}
        {cited.length > 0 && (
          <div>
            <h4 className="font-sans text-xs font-semibold text-stone-500">Words and names</h4>
            <p className="leading-relaxed">
              {cited.map((f) => (
                <ItemLink key={f.item} item={f.item!} />
              ))}
            </p>
            {cited.some((f) => f.kind === "root") && <p className="mt-1 text-xs text-stone-500">Hebrew and Greek: {STEPBIBLE.credit}.</p>}
          </div>
        )}
        {patterns.length > 0 && (
          <div>
            <h4 className="font-sans text-xs font-semibold text-stone-500">Patterns a computer found</h4>
            {patterns.map((f) => (
              <p key={f.label} className="mb-2 leading-relaxed whitespace-pre-line text-stone-600 dark:text-stone-400">
                <Rich text={f.text} index={index} />
              </p>
            ))}
          </div>
        )}
        {others.length > 0 && <p className="text-xs text-stone-500">Many are gathered by a computer; the answer uses only what helps.</p>}
      </div>
    </details>
  );
}
