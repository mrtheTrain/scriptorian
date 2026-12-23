import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Highlighter, NotebookPen, Table, Waypoints } from "lucide-react";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/export";
import { keepNoteDraft } from "../lib/drafts";
import { allTags, COLORS, deleteConnection, deleteNote, parseRef, passageLabel, passagePath, saveConnection, saveNote, setHighlight, useNotebook, type Color, type Note, type Notebook } from "../lib/notebook";
import { entries, notebookCsv, type Entry, type Filter, type Show } from "../lib/notebookView";
import { loadVerseIndex, type VerseIndex } from "../lib/stats";
import { useAsync } from "../lib/useAsync";
import { Breadcrumbs, Loading, PageTitle, Problem } from "../ui";
import { ConnectionView } from "../components/notebook/ConnectionEditor";
import { Finish } from "../components/notebook/ConnectPanel";
import { PassageText } from "../components/notebook/Items";
import { NoteBody, NoteEditor, Waiting } from "../components/notebook/NoteEditor";
import { link, SignInFirst } from "../components/notebook/shared";

const PAGE = 30;
const SHOW: [Show, string][] = [
  ["all", "Everything"],
  ["notes", "Notes"],
  ["connections", "Connections"],
  ["highlights", "Highlights"],
];
const chip = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm font-medium whitespace-nowrap ${
    on ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-100" : "border-stone-300 hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800"
  }`;

function Title() {
  return (
    <>
      <PageTitle>Your notebook</PageTitle>
      <h1 className="font-display text-3xl font-semibold">Your notebook</h1>
    </>
  );
}

/** Everything the reader has written, connected and highlighted. */
export default function NotebookPage() {
  const { available, ready, user } = useAuth();
  const notebook = useNotebook(user?.uid);
  const index = useAsync(loadVerseIndex, []);

  if (!available)
    return (
      <div className="space-y-3">
        <Title />
        <p className="text-stone-600 dark:text-stone-400">Sign-in isn't set up on this copy of Scriptorian.</p>
      </div>
    );
  if (!ready) return <Loading />;
  if (!user)
    return (
      <div className="space-y-4">
        <Title />
        <p className="text-stone-700 dark:text-stone-300">A place for what you find: notes on verses, highlights, and connections between verses, words and people.</p>
        <SignInFirst>Sign in to begin. Your notebook is kept in your account, where only you can see it.</SignInFirst>
      </div>
    );
  if (index.error) return <Problem>The list of books couldn't be loaded. Please reload the page.</Problem>;
  if (!notebook || !index.data) return <Loading />;
  return <Shelf notebook={notebook} index={index.data} uid={user.uid} />;
}

function Shelf({ notebook, index, uid }: { notebook: Notebook; index: VerseIndex; uid: string }) {
  const [params, setParams] = useSearchParams();
  const [pages, setPages] = useState(1);
  const [failed, setFailed] = useState(false);
  const asked = params.get("show");
  const show = SHOW.find(([k]) => k === asked)?.[0] ?? "all";
  const color = COLORS.find((c) => c === params.get("color")) ?? "";
  const filter: Filter = { show, q: params.get("q") ?? "", tag: params.get("tag") ?? "", color, order: params.get("order") === "scripture" ? "scripture" : "newest" };
  const set = (part: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(part)) if (v) next.set(k, v);
      else next.delete(k);
    setPages(1);
    setParams(next, { replace: true });
  };
  const list = useMemo(() => entries(notebook, index, filter), [notebook, index, params]);
  const tags = allTags(notebook);
  const known = tags.map(([t]) => t);
  const counts = { all: 0, notes: notebook.notes.length, connections: notebook.connections.length, highlights: notebook.highlights.size };
  counts.all = counts.notes + counts.connections + counts.highlights;
  const act = (write: Promise<unknown>) => {
    setFailed(false);
    write.catch(() => setFailed(true));
  };

  return (
    <div className="space-y-5">
      <header className="space-y-1.5">
        <Title />
        <p className="text-stone-700 dark:text-stone-300">What you've written, connected and highlighted. Only you can see it.</p>
      </header>

      {counts.all === 0 ? (
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white/80 p-5 dark:border-stone-800 dark:bg-stone-900/80">
          <p className="font-semibold">Nothing here yet.</p>
          <p className="text-stone-700 dark:text-stone-300">
            While you read, choose a verse by its number. <strong>Note</strong> keeps your thoughts beside it, a color highlights it, and <strong>Connect</strong> joins it with other verses, words and names.
          </p>
          <Link to="/" className={link}>
            Open the scriptures
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label="Show">
              {SHOW.map(([k, label]) => (
                <button key={k} aria-pressed={show === k} onClick={() => set({ show: k === "all" ? "" : k, color: "" })} className={chip(show === k)}>
                  {label} <span className="text-xs text-stone-500 tabular-nums">{counts[k]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={filter.q}
                onChange={(e) => set({ q: e.target.value })}
                placeholder="Search your notebook…"
                aria-label="Search your notebook"
                className="min-w-0 flex-1 basis-48 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-sm focus:border-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-900"
              />
              <select value={filter.order} onChange={(e) => set({ order: e.target.value === "scripture" ? "scripture" : "" })} aria-label="Order" className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900">
                <option value="newest">Newest first</option>
                <option value="scripture">In scripture order</option>
              </select>
              <button onClick={() => downloadCsv("Your notebook", notebookCsv(list, index))} disabled={!list.length} className={`inline-flex items-center gap-1.5 ${chip(false)} py-1.5 disabled:opacity-50`}>
                <Table aria-hidden className="size-4 text-amber-700 dark:text-amber-400" /> Spreadsheet
              </button>
            </div>
            {show === "highlights" && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Color">
                {COLORS.filter((c) => [...notebook.highlights.values()].some((h) => h.color === c)).map((c) => (
                  <button key={c} aria-pressed={color === c} onClick={() => set({ color: color === c ? "" : c })} className={`inline-flex items-center gap-1.5 capitalize ${chip(color === c)}`}>
                    <Swatch color={c} /> {c}
                  </button>
                ))}
              </div>
            )}
            {show !== "highlights" && tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tags">
                {tags.slice(0, 20).map(([t, n]) => (
                  <button key={t} aria-pressed={filter.tag === t} onClick={() => set({ tag: filter.tag === t ? "" : t })} className={chip(filter.tag === t)}>
                    {t} <span className="text-xs text-stone-500 tabular-nums">{n}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {failed && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              That change couldn't be saved. Please try again.
            </p>
          )}
          {list.length === 0 && <p className="text-stone-600 dark:text-stone-400">{filter.q || filter.tag || color ? "Nothing in your notebook matches." : `You have no ${show} yet.`}</p>}
          <ul className="space-y-3">
            {list.slice(0, pages * PAGE).map((e) => (
              <li key={`${e.kind} ${e.kind === "note" ? e.note.id : e.kind === "connection" ? e.connection.id : e.highlight.ref}`} className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
                <EntryCard entry={e} index={index} known={known} uid={uid} act={act} onTag={(tag) => set({ tag })} />
              </li>
            ))}
          </ul>
          {list.length > pages * PAGE && (
            <button onClick={() => setPages(pages + 1)} className={`${chip(false)} px-4 py-2`}>
              Show more ({list.length - pages * PAGE} left)
            </button>
          )}
        </>
      )}
    </div>
  );
}

const Swatch = ({ color }: { color: Color }) => <span aria-hidden className="inline-block size-3.5 rounded-full border border-stone-900/15 dark:border-stone-100/25" style={{ background: `var(--mark-${color})` }} />;

function EntryCard({ entry: e, index, known, uid, act, onTag }: { entry: Entry; index: VerseIndex; known: string[]; uid: string; act: (write: Promise<unknown>) => void; onTag: (tag: string) => void }) {
  if (e.kind === "connection")
    return (
      <>
        <Kind icon={Waypoints}>Connection</Kind>
        <ConnectionView connection={e.connection} known={known} onSave={(c) => act(saveConnection(uid, c, e.connection.id))} onDelete={() => act(deleteConnection(uid, e.connection.id))} onTag={onTag} />
      </>
    );
  if (e.kind === "note") return <NoteCard note={e.note} index={index} known={known} uid={uid} act={act} onTag={onTag} />;
  const p = parseRef(e.highlight.ref);
  return (
    <>
      <div className="mb-1 flex items-center justify-between gap-3">
        <Link to={passagePath(p)} className={link}>
          {passageLabel(p, index)}
        </Link>
        <span className="flex items-center gap-3 text-sm">
          {e.highlight.waiting && <Waiting />}
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-500 capitalize">
            <Swatch color={e.highlight.color} /> {e.highlight.color}
          </span>
          <button onClick={() => act(setHighlight(uid, e.highlight.ref, null))} className="text-stone-500 hover:underline" aria-label={`Remove the highlight on ${passageLabel(p, index)}`}>
            Remove
          </button>
        </span>
      </div>
      <PassageText passage={p} />
    </>
  );
}

const Kind = ({ icon: Icon, children }: { icon: typeof Highlighter; children: string }) => (
  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-stone-500 uppercase">
    <Icon aria-hidden className="size-3.5" /> {children}
  </p>
);

function NoteCard({ note, index, known, uid, act, onTag }: { note: Note; index: VerseIndex; known: string[]; uid: string; act: (write: Promise<unknown>) => void; onTag: (tag: string) => void }) {
  const [editing, setEditing] = useState(false);
  const p = parseRef(note.ref, note.endRef);
  const lastVerse = index.layout.books[index.bookIndex(p.volume, p.book)]?.c[p.chapter - 1] ?? p.end;
  return (
    <>
      <Kind icon={NotebookPen}>Note</Kind>
      <Link to={passagePath(p)} className={link}>
        {passageLabel(p, index)}
      </Link>
      <PassageText passage={p} className="mb-2.5 line-clamp-3 border-l-2 border-amber-300 pl-3 text-sm text-stone-600 dark:border-amber-800 dark:text-stone-400" />
      {editing ? (
        <NoteEditor
          verse={note.ref}
          lastVerse={lastVerse}
          note={note}
          known={known}
          onSave={(d) => {
            setEditing(false);
            act(
              saveNote(uid, d, note.id).catch((err) => {
                keepNoteDraft(note.id, d); // refused by the server: Edit shows these words again
                throw err;
              }),
            );
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <NoteBody note={note} onEdit={() => setEditing(true)} onDelete={() => act(deleteNote(uid, note.id))} onTag={onTag} />
      )}
    </>
  );
}

/** Finishing a connection away from the reader: /notebook/connect. */
export function ConnectPage() {
  const navigate = useNavigate();
  const { available } = useAuth();
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Your notebook", to: "/notebook" }, { label: "A connection" }]} />
      <PageTitle>A connection</PageTitle>
      <h1 className="font-display text-3xl font-semibold">A connection</h1>
      <p className="text-stone-700 dark:text-stone-300">Set verses, words and names side by side, and say what you see. What you gather stays here while you look elsewhere.</p>
      {available ? <Finish onSaved={() => navigate("/notebook?show=connections", { replace: true })} onLeave={() => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate("/notebook"))} /> : <p>Sign-in isn't set up on this copy of Scriptorian, so connections can't be saved.</p>}
    </div>
  );
}
