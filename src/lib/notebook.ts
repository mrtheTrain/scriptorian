/**
 * The reader's notebook (signed in), in Firestore under users/{uid}:
 *   highlights/{verse ref}  { color, updatedAt }                               one per verse
 *   notes/{auto id}         { ref, endRef?, text, tags, createdAt, updatedAt }  on a verse or a passage
 *   connections/{auto id}   { items, text, tags, createdAt, updatedAt }         things that belong together, and why
 * firestore.rules allows exactly these fields; keep the limits below in step with it.
 *
 * A connection's items are strings, each saying what kind of thing it is:
 *   "verse:bofm.alma.32.21", "verse:bofm.alma.32.21-23"   a verse, or verses of one chapter
 *   "word:faith"                                          a word as the scriptures spell it
 *   "root:H0157G"                                         a Hebrew or Greek word (Strong's number)
 *   "name:Alma the Elder", "name:Joseph@ot"               a person, place or people (with its volume when shared)
 *
 * Everything is kept on the device as well (persistent cache, src/lib/firebase.ts), so it reads and writes
 * without a connection. A write shows at once and its promise settles only when the server has it: never make
 * the reader wait for one.
 */
import { useCallback, useSyncExternalStore } from "react";
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, type DocumentData, type QueryDocumentSnapshot, type Timestamp } from "firebase/firestore";
import { db } from "./firebase";
import { parseStrong, strongLabel } from "./originals";
import { namePath } from "./names";
import type { VerseIndex } from "./stats";

export const COLORS = ["yellow", "green", "blue", "pink", "purple"] as const;
export type Color = (typeof COLORS)[number];

/** Keep in step with firestore.rules. */
export const MAX_TEXT = 20000;
export const MAX_ITEMS = 12;
export const MAX_TAGS = 20;
export const MAX_TAG = 30;

type Saved = { id: string; text: string; tags: string[]; createdAt: Date | null; updatedAt: Date | null; /** Not on the server yet. */ waiting: boolean };
export type Note = Saved & { ref: string; endRef?: string };
export type Connection = Saved & { items: string[] };
export type Highlight = { ref: string; color: Color; updatedAt: Date | null; waiting: boolean };
export type Notebook = { notes: Note[]; connections: Connection[]; highlights: Map<string, Highlight> };

// ---- Verses and items ----

export type Passage = { volume: string; book: string; chapter: number; verse: number; end: number };

/** "bofm.alma.32.21" (and a last verse in the same chapter) as its parts. */
export function parseRef(ref: string, endRef?: string): Passage {
  const [volume, book, chapter, verse] = ref.split(".");
  return { volume, book, chapter: Number(chapter), verse: Number(verse), end: Number(endRef?.split(".")[3] ?? verse) };
}

export type Item = ({ kind: "verse" } & Passage) | { kind: "word"; word: string } | { kind: "root"; strong: string } | { kind: "name"; label: string; volume?: string };

/** What an item says it is, or null when it isn't one. */
export function parseItem(item: string): Item | null {
  const at = item.indexOf(":");
  const [kind, rest] = [item.slice(0, at), item.slice(at + 1)];
  if (kind === "verse") {
    const m = /^([a-z0-9-]+)\.([a-z0-9-]+)\.(\d+)\.(\d+)(?:-(\d+))?$/.exec(rest);
    return m && { kind, volume: m[1], book: m[2], chapter: Number(m[3]), verse: Number(m[4]), end: Number(m[5] ?? m[4]) };
  }
  if (kind === "word") return /^[a-z][a-z'-]{0,30}$/.test(rest) ? { kind, word: rest } : null;
  if (kind === "root") return /^[HG]\d{1,5}[A-Za-z]?$/.test(rest) ? { kind, strong: rest } : null;
  if (kind === "name") {
    const m = /^([^|@]{1,70})(?:@([a-z]+))?$/.exec(rest);
    return m && { kind, label: m[1], volume: m[2] };
  }
  return null;
}

export const verseItem = (volume: string, book: string, chapter: number, verse: number, end = verse) => `verse:${volume}.${book}.${chapter}.${verse}${end > verse ? `-${end}` : ""}`;
/** The item for a word of the text, or null for something that isn't one word ("Beth-el" is). */
export function wordItem(word: string): string | null {
  const w = word.toLowerCase().replace(/’/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, "").replace(/'s$/, "");
  return /^[a-z][a-z'-]{0,30}$/.test(w) ? `word:${w}` : null;
}
/** The item for a name's page ("/names/Joseph?v=ot"), which carries the volume only when the name needs it. */
export function nameItem(path: string): string {
  const [label, query] = path.replace(/^\/names\//, "").split("?");
  const volume = new URLSearchParams(query).get("v");
  return `name:${decodeURIComponent(label)}${volume ? `@${volume}` : ""}`;
}
export const rootItem = (strong: string) => `root:${strong}`;

/** "Alma 32:21–23". Without the list of books, the book's id stands in. */
export function passageLabel(p: Passage, index?: VerseIndex): string {
  const title = index?.layout.books.find((b) => b.v === p.volume && b.b === p.book)?.t ?? p.book;
  return `${title} ${p.chapter}:${p.verse}${p.end > p.verse ? `–${p.end}` : ""}`;
}
export const passagePath = (p: Passage) => `/${p.volume}/${p.book}/${p.chapter}#v${p.verse}`;

export function itemLabel(item: string, index?: VerseIndex): string {
  const i = parseItem(item);
  if (!i) return item;
  if (i.kind === "verse") return passageLabel(i, index);
  if (i.kind === "word") return i.word;
  if (i.kind === "root") return strongLabel(parseStrong(i.strong) ?? i.strong);
  return i.label;
}
export function itemPath(item: string): string {
  const i = parseItem(item);
  if (!i) return "/notebook";
  if (i.kind === "verse") return passagePath(i);
  if (i.kind === "word") return `/word/${encodeURIComponent(i.word)}`;
  if (i.kind === "root") return `/root/${i.strong}`;
  return namePath(i.label, i.volume);
}
export const ITEM_KIND = { verse: "Verse", word: "Word", root: "Hebrew or Greek", name: "Name" } as const;

/** Whether two items speak of the same thing: verses that overlap, a root by any spelling of its number. */
export function sameItem(a: string, b: string): boolean {
  if (a === b) return true;
  const [x, y] = [parseItem(a), parseItem(b)];
  if (x?.kind === "verse" && y?.kind === "verse") return x.volume === y.volume && x.book === y.book && x.chapter === y.chapter && x.verse <= y.end && y.verse <= x.end;
  if (x?.kind === "root" && y?.kind === "root") return strongLabel(parseStrong(x.strong) ?? x.strong) === strongLabel(parseStrong(y.strong) ?? y.strong);
  return false;
}

/** The notes on a verse, including those on a passage it is part of. */
export const notesOn = (notes: Note[], at: Omit<Passage, "end">) =>
  notes.filter((n) => {
    const p = parseRef(n.ref, n.endRef);
    return p.volume === at.volume && p.book === at.book && p.chapter === at.chapter && p.verse <= at.verse && at.verse <= p.end;
  });
export const connectionsWith = (connections: Connection[], item: string) => connections.filter((c) => c.items.some((i) => sameItem(i, item)));

/** Tags as typed ("faith, Come Follow Me, #hope"), spelled the way the reader spelled them before. */
export function parseTags(typed: string, known: string[] = []): string[] {
  const spelled = new Map(known.map((t) => [t.toLowerCase(), t]));
  const out = new Map<string, string>();
  for (const raw of typed.split(",")) {
    const t = raw.trim().replace(/^#+/, "").replace(/\s+/g, " ").slice(0, MAX_TAG).trim();
    if (t && !out.has(t.toLowerCase())) out.set(t.toLowerCase(), spelled.get(t.toLowerCase()) ?? t);
  }
  return [...out.values()].slice(0, MAX_TAGS);
}
/** Every tag in the notebook, the most used first. */
export function allTags(nb: Notebook): [tag: string, uses: number][] {
  const n = new Map<string, number>();
  for (const x of [...nb.notes, ...nb.connections]) for (const t of x.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// ---- The live notebook: one set of listeners however many places show it ----

const date = (v: unknown) => (v as Timestamp | null)?.toDate?.() ?? null;
const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
type Snap = QueryDocumentSnapshot<DocumentData>;
const saved = (d: Snap): Saved => {
  const v = d.data({ serverTimestamps: "estimate" });
  return { id: d.id, text: String(v.text ?? ""), tags: strings(v.tags), createdAt: date(v.createdAt), updatedAt: date(v.updatedAt), waiting: d.metadata.hasPendingWrites };
};
const newest = (a: Saved, b: Saved) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);

const listeners = new Set<() => void>();
let live: { uid: string; parts: Partial<Notebook>; notebook: Notebook | null; stop: () => void } | null = null;
let resting: ReturnType<typeof setTimeout> | undefined;

function start(uid: string) {
  const store = db;
  if (!store) return;
  const mine = { uid, parts: {} as Partial<Notebook>, notebook: null as Notebook | null, stop: () => {} };
  const got = (part: Partial<Notebook>) => {
    if (live !== mine) return;
    Object.assign(mine.parts, part);
    const { notes, connections, highlights } = mine.parts;
    if (notes && connections && highlights) mine.notebook = { notes, connections, highlights };
    listeners.forEach((f) => f());
  };
  const watch = (name: string, read: (docs: Snap[]) => Partial<Notebook>) =>
    onSnapshot(collection(store, "users", uid, name), { includeMetadataChanges: true }, (snap) => got(read(snap.docs)), () => got(read([])));
  live = mine;
  const offs = [
    watch("notes", (docs) => ({ notes: docs.map((d) => ({ ...saved(d), ref: String(d.data().ref), endRef: d.data().endRef as string | undefined })).sort(newest) })),
    watch("connections", (docs) => ({ connections: docs.map((d) => ({ ...saved(d), items: strings(d.data().items) })).sort(newest) })),
    watch("highlights", (docs) => ({
      highlights: new Map(docs.map((d) => [d.id, { ref: d.id, color: d.data().color as Color, updatedAt: date(d.data({ serverTimestamps: "estimate" }).updatedAt), waiting: d.metadata.hasPendingWrites }])),
    })),
  ];
  mine.stop = () => offs.forEach((off) => off());
}
function stop() {
  live?.stop();
  live = null;
}

/** The reader's notes, connections and highlights, live. Null until they are read, and when signed out. */
export function useNotebook(uid: string | undefined): Notebook | null {
  const subscribe = useCallback(
    (f: () => void) => {
      if (!uid || !db) return () => {};
      clearTimeout(resting);
      listeners.add(f);
      if (live?.uid !== uid) {
        stop();
        start(uid);
      }
      return () => {
        listeners.delete(f);
        // Turning a page lets go and takes hold again: keep listening for a while rather than read everything twice.
        if (!listeners.size) resting = setTimeout(stop, 30_000);
      };
    },
    [uid],
  );
  const read = () => (uid && live?.uid === uid ? live.notebook : null);
  return useSyncExternalStore(subscribe, read, () => null);
}
/** Signing out: stop listening at once. */
export function closeNotebook() {
  clearTimeout(resting);
  stop();
  listeners.forEach((f) => f());
}

// ---- Saving ----

const mine = (uid: string, name: string) => collection(db!, "users", uid, name);
const clean = (text: string, tags: string[]) => ({ text: text.trim().slice(0, MAX_TEXT), tags: tags.slice(0, MAX_TAGS), updatedAt: serverTimestamp() });

export async function setHighlight(uid: string, ref: string, color: Color | null) {
  if (!db) return;
  const at = doc(mine(uid, "highlights"), ref);
  await (color ? setDoc(at, { color, updatedAt: serverTimestamp() }) : deleteDoc(at));
}

export type NoteDraft = { ref: string; endRef?: string; text: string; tags: string[] };
/** Saves a new note, or changes the one with this id. */
export async function saveNote(uid: string, note: NoteDraft, id?: string) {
  if (!db || !note.text.trim()) return;
  const body = { ref: note.ref, ...clean(note.text, note.tags) };
  if (id) await updateDoc(doc(mine(uid, "notes"), id), { ...body, endRef: note.endRef ?? deleteField() });
  else await addDoc(mine(uid, "notes"), { ...body, ...(note.endRef && { endRef: note.endRef }), createdAt: serverTimestamp() });
}
export async function deleteNote(uid: string, id: string) {
  if (db) await deleteDoc(doc(mine(uid, "notes"), id));
}

export type ConnectionDraft = { items: string[]; text: string; tags: string[] };
export const canSave = (c: ConnectionDraft) => c.items.length >= 2 && c.items.length <= MAX_ITEMS;
/** Saves a new connection, or changes the one with this id. */
export async function saveConnection(uid: string, c: ConnectionDraft, id?: string) {
  if (!db || !canSave(c)) return;
  const body = { items: c.items, ...clean(c.text, c.tags) };
  if (id) await updateDoc(doc(mine(uid, "connections"), id), body);
  else await addDoc(mine(uid, "connections"), { ...body, createdAt: serverTimestamp() });
}
export async function deleteConnection(uid: string, id: string) {
  if (db) await deleteDoc(doc(mine(uid, "connections"), id));
}
