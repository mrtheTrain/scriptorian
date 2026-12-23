import { Link } from "react-router";
import { BookOpen, Languages, Type, UserRound } from "lucide-react";
import { lookup } from "../../lib/dictionary";
import { loadNames } from "../../lib/insights";
import { findName, KIND_LABEL } from "../../lib/names";
import { ITEM_KIND, itemLabel, itemPath, parseItem, type Passage } from "../../lib/notebook";
import { loadLexEntry, STEPBIBLE } from "../../lib/originals";
import { loadBook } from "../../lib/scriptures";
import { loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { link } from "./shared";

const ICONS = { verse: BookOpen, word: Type, root: Languages, name: UserRound };

/** The words of a verse, or of a short passage with its verse numbers. */
export async function passageText({ volume, book, chapter, verse, end }: Passage): Promise<string> {
  const verses = (await loadBook(volume, book)).chapters[chapter - 1]?.verses.slice(verse - 1, end) ?? [];
  return verses.length > 1 ? verses.map((t, i) => `${verse + i} ${t}`).join(" ") : (verses[0] ?? "");
}
export function PassageText({ passage, className = "" }: { passage: Passage; className?: string }) {
  const { data } = useAsync(() => passageText(passage).catch(() => ""), [passage.volume, passage.book, passage.chapter, passage.verse, passage.end]);
  return data ? <p className={`font-scripture leading-relaxed ${className}`}>{data}</p> : null;
}

/** A line about a word, root or name: its first definition, its gloss, how often it is mentioned. */
async function about(item: string): Promise<string> {
  const i = parseItem(item);
  if (i?.kind === "word") {
    const senses = (await lookup(i.word)).entries.flatMap((e) => e.p).filter((p) => !p.startsWith("["));
    return senses[0] ? `Webster 1828: ${senses[0].replace(/^1\.\s*/, "")}` : "";
  }
  if (i?.kind === "root") {
    const e = await loadLexEntry(i.strong);
    return e ? `${e.w} (${e.t}): ${e.g}. ${STEPBIBLE.credit}` : "";
  }
  if (i?.kind === "name") {
    const names = await loadNames();
    const n = findName(names, i.label, i.volume);
    if (n === null) return "";
    const [, kind, , verses] = names.nodes[n];
    return `${KIND_LABEL[kind]}, in ${verses.length.toLocaleString()} ${verses.length === 1 ? "verse" : "verses"}`;
  }
  return "";
}

/** One thing in a connection: what it is, a link to it, and a glimpse of it. */
export function ItemView({ item, full = false }: { item: string; /** The whole verse rather than its first lines. */ full?: boolean }) {
  const i = parseItem(item);
  const index = useAsync(loadVerseIndex, []);
  const note = useAsync(() => about(item).catch(() => ""), [item]);
  if (!i) return null;
  const Icon = ICONS[i.kind];
  return (
    <div className="flex min-w-0 gap-2.5">
      <Icon aria-hidden className="mt-1 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
      <div className="min-w-0">
        <Link to={itemPath(item)} className={link}>
          <span className="sr-only">{ITEM_KIND[i.kind]}:</span> {itemLabel(item, index.data)}
        </Link>
        {i.kind === "verse" ? <PassageText passage={i} className={full ? "" : "line-clamp-2 text-sm"} /> : note.data && <p className="line-clamp-2 text-sm text-stone-600 dark:text-stone-400">{note.data}</p>}
      </div>
    </div>
  );
}
