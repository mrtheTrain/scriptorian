import { useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "../../lib/auth";
import { getNoteDraft, keepNoteDraft } from "../../lib/drafts";
import { allTags, deleteNote, notesOn, parseRef, passageLabel, saveNote, useNotebook, verseItem, type NoteDraft } from "../../lib/notebook";
import { loadVerseIndex } from "../../lib/stats";
import { verseRef } from "../../lib/scriptures";
import { useAsync } from "../../lib/useAsync";
import Sheet from "../Sheet";
import { GatheredBar, YourConnections } from "./Gathering";
import { NoteBody, NoteEditor } from "./NoteEditor";
import { link, quiet, SignInFirst } from "./shared";

/** The reader's own notes on a verse, and the connections it is in. */
export default function NotesPanel({
  volume,
  book,
  chapter,
  verse,
  lastVerse,
  title,
  onConnect,
  onClose,
  onClickCapture,
}: {
  volume: string;
  book: string;
  chapter: number;
  verse: number;
  lastVerse: number;
  /** "Alma 32". */
  title: string;
  onConnect: () => void;
  onClose: () => void;
  onClickCapture?: (e: MouseEvent) => void;
}) {
  const { user } = useAuth();
  const notebook = useNotebook(user?.uid);
  const index = useAsync(loadVerseIndex, []);
  const ref = verseRef(volume, book, chapter, verse);
  const [writing, setWriting] = useState(() => Boolean(getNoteDraft(ref)));
  const [editing, setEditing] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const notes = notebook ? notesOn(notebook.notes, { volume, book, chapter, verse }) : [];
  const known = notebook ? allTags(notebook).map(([t]) => t) : [];
  const save = (draft: NoteDraft, id?: string) => {
    setFailed(false);
    setWriting(false);
    setEditing(null);
    // Refused by the server: the words go back where they were being written.
    if (user)
      saveNote(user.uid, draft, id).catch(() => {
        keepNoteDraft(id ?? draft.ref, draft);
        setFailed(true);
        if (id) setEditing(id);
        else setWriting(true);
      });
  };

  return (
    <Sheet
      label={`Your notes on ${title}:${verse}`}
      title={`Your notes on ${title}:${verse}`}
      onClose={onClose}
      onClickCapture={onClickCapture}
      footer={
        <>
          <GatheredBar onFinish={onConnect} />
          <div className="flex items-center justify-between gap-3 text-xs text-stone-500">
            <span>Only you can see these.</span>
            <Link to="/notebook" className={link}>
              Open your notebook
            </Link>
          </div>
        </>
      }
    >
      {!user ? (
        <SignInFirst>Sign in to write notes, highlight verses and save connections. They are kept in your account, where only you can see them.</SignInFirst>
      ) : !notebook ? (
        <p className="text-stone-500">Opening your notes…</p>
      ) : (
        <div className="space-y-4">
          {failed && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              That couldn't be saved. Please try again.
            </p>
          )}
          {notes.length > 0 && (
            <ul className="space-y-3">
              {notes.map((n) => {
                const p = parseRef(n.ref, n.endRef);
                return (
                  <li key={n.id} className="rounded-xl border border-stone-200 p-3.5 dark:border-stone-700">
                    {(p.end > p.verse || p.verse !== verse) && <p className="mb-1 text-xs font-semibold text-stone-500">On {passageLabel(p, index.data)}</p>}
                    {editing === n.id ? (
                      <NoteEditor verse={n.ref} lastVerse={lastVerse} note={n} known={known} onSave={(d) => save(d, n.id)} onCancel={() => setEditing(null)} />
                    ) : (
                      <NoteBody note={n} onEdit={() => setEditing(n.id)} onDelete={() => void deleteNote(user.uid, n.id).catch(() => setFailed(true))} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {writing || !notes.length ? (
            <NoteEditor key={ref} verse={ref} lastVerse={lastVerse} known={known} onSave={(d) => save(d)} onCancel={notes.length ? () => setWriting(false) : undefined} />
          ) : (
            !editing && (
              <button onClick={() => setWriting(true)} className={`-ml-3 ${quiet}`}>
                + Add a note
              </button>
            )
          )}
          <YourConnections item={verseItem(volume, book, chapter, verse)} heading={<h3 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">In your connections</h3>} />
        </div>
      )}
    </Sheet>
  );
}
