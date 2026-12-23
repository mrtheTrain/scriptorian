/** Searching, ordering and exporting the notebook: what /notebook shows. */
import type { Csv } from "./export";
import { SITE } from "./export";
import { itemLabel, parseItem, parseRef, passageLabel, passagePath, type Color, type Connection, type Highlight, type Note, type Notebook } from "./notebook";
import type { VerseIndex } from "./stats";

export type Entry = { kind: "note"; at: number; when: number; note: Note } | { kind: "connection"; at: number; when: number; connection: Connection } | { kind: "highlight"; at: number; when: number; highlight: Highlight };
export type Show = "all" | "notes" | "connections" | "highlights";
export type Filter = { show: Show; q?: string; tag?: string; color?: Color | ""; order: "newest" | "scripture" };

/** Where a verse stands in the scriptures, for reading order; last when it isn't there. */
const place = (index: VerseIndex, ref: string) => {
  const p = parseRef(ref);
  return index.bookIndex(p.volume, p.book) < 0 ? Infinity : index.id(p.volume, p.book, p.chapter, p.verse);
};
const connectionPlace = (index: VerseIndex, c: Connection) =>
  Math.min(...c.items.map((i) => parseItem(i)).map((i) => (i?.kind === "verse" ? place(index, `${i.volume}.${i.book}.${i.chapter}.${i.verse}`) : Infinity)));

/** The notebook's entries that fit, in order. Highlights have no words of their own: they are found by reference or color. */
export function entries(nb: Notebook, index: VerseIndex, f: Filter): Entry[] {
  const out: Entry[] = [];
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => {
    const t = text.toLowerCase();
    return words.every((w) => t.includes(w));
  };
  const tagged = (tags: string[]) => !f.tag || tags.some((t) => t.toLowerCase() === f.tag!.toLowerCase());
  const when = (d: Date | null) => d?.getTime() ?? 0;
  if (f.show === "all" || f.show === "notes")
    for (const note of nb.notes)
      if (tagged(note.tags) && has(`${note.text} ${note.tags.join(" ")} ${passageLabel(parseRef(note.ref, note.endRef), index)}`)) out.push({ kind: "note", at: place(index, note.ref), when: when(note.createdAt), note });
  if (f.show === "all" || f.show === "connections")
    for (const connection of nb.connections)
      if (tagged(connection.tags) && has(`${connection.text} ${connection.tags.join(" ")} ${connection.items.map((i) => itemLabel(i, index)).join(" ")}`))
        out.push({ kind: "connection", at: connectionPlace(index, connection), when: when(connection.createdAt), connection });
  if ((f.show === "all" || f.show === "highlights") && !f.tag)
    for (const highlight of nb.highlights.values())
      if ((f.show === "all" || !f.color || highlight.color === f.color) && has(`${passageLabel(parseRef(highlight.ref), index)} ${highlight.color}`))
        out.push({ kind: "highlight", at: place(index, highlight.ref), when: when(highlight.updatedAt), highlight });
  return out.sort((a, b) => (f.order === "newest" ? b.when - a.when || a.at - b.at : a.at - b.at || b.when - a.when));
}

/** The shown entries as a spreadsheet. */
export function notebookCsv(list: Entry[], index: VerseIndex): Csv {
  const date = (n: number) => (n ? new Date(n).toISOString().slice(0, 10) : "");
  return {
    header: ["Kind", "Date", "About", "Text", "Tags", "Link"],
    rows: list.map((e) => {
      if (e.kind === "connection") return ["Connection", date(e.when), e.connection.items.map((i) => itemLabel(i, index)).join("; "), e.connection.text, e.connection.tags.join(", "), ""];
      const p = e.kind === "note" ? parseRef(e.note.ref, e.note.endRef) : parseRef(e.highlight.ref);
      const link = `https://${SITE}${passagePath(p)}`;
      return e.kind === "note" ? ["Note", date(e.when), passageLabel(p, index), e.note.text, e.note.tags.join(", "), link] : ["Highlight", date(e.when), passageLabel(p, index), e.highlight.color, "", link];
    }),
  };
}
