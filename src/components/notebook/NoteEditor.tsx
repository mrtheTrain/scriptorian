import { useEffect, useRef, useState, type FormEvent } from "react";
import { CloudOff } from "lucide-react";
import { getNoteDraft, keepNoteDraft } from "../../lib/drafts";
import { MAX_TEXT, parseRef, type Note, type NoteDraft } from "../../lib/notebook";
import TagField from "./TagField";
import { DeleteButton, field, primary, quiet, Tags } from "./shared";

/**
 * Writing a note on a verse, or on a passage beginning with it. What's typed is kept on the device until it is
 * saved or given up (src/lib/drafts.ts), so closing the panel by accident loses nothing.
 */
export function NoteEditor({
  verse,
  lastVerse,
  note,
  known,
  onSave,
  onCancel,
}: {
  /** The verse ref the note begins at. */
  verse: string;
  /** The chapter's last verse. */
  lastVerse: number;
  /** The note being changed; a new one without it. */
  note?: Note;
  known: string[];
  onSave: (draft: NoteDraft) => void;
  onCancel?: () => void;
}) {
  const place = note?.id ?? verse;
  const [draft, setDraft] = useState<NoteDraft>(() => getNoteDraft(place) ?? { ref: note?.ref ?? verse, endRef: note?.endRef, text: note?.text ?? "", tags: note?.tags ?? [] });
  const box = useRef<HTMLTextAreaElement>(null);
  const { chapter, verse: first, end } = parseRef(draft.ref, draft.endRef);
  const change = (part: Partial<NoteDraft>) => {
    const next = { ...draft, ...part };
    setDraft(next);
    keepNoteDraft(place, next);
  };

  // After the panel has taken the focus (Sheet.tsx): the reader came to write.
  useEffect(() => {
    const t = setTimeout(() => box.current?.focus({ preventScroll: true }), 60);
    return () => clearTimeout(t);
  }, []);

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    if (!draft.text.trim()) return;
    keepNoteDraft(place, null);
    onSave(draft);
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <textarea
        ref={box}
        value={draft.text}
        onChange={(e) => change({ text: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && (e.ctrlKey || e.metaKey) && save()}
        maxLength={MAX_TEXT}
        rows={5}
        aria-label={note ? "Change your note" : "Your note"}
        placeholder="What stands out to you here?"
        className={`${field} leading-relaxed`}
      />
      {lastVerse > first && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          About
          <select
            value={end}
            onChange={(e) => change({ endRef: Number(e.target.value) > first ? draft.ref.replace(/\d+$/, e.target.value) : undefined })}
            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 font-normal dark:border-stone-700 dark:bg-stone-900"
          >
            <option value={first}>
              verse {first} ({chapter}:{first})
            </option>
            {Array.from({ length: lastVerse - first }, (_, i) => first + i + 1).map((v) => (
              <option key={v} value={v}>
                verses {first}–{v}
              </option>
            ))}
          </select>
        </label>
      )}
      <TagField value={draft.tags} known={known} onChange={(tags) => change({ tags })} />
      <div className="flex items-center gap-2">
        <button disabled={!draft.text.trim()} className={primary}>
          {note ? "Save changes" : "Save note"}
        </button>
        {onCancel && (
          <button type="button" onClick={() => (keepNoteDraft(place, null), onCancel())} className={quiet}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** Shown on anything that hasn't reached the reader's account yet. */
export const Waiting = () => (
  <span className="inline-flex items-center gap-1 text-xs text-stone-500" title="Saved on this device. It goes to your account when there is a connection.">
    <CloudOff aria-hidden className="size-3.5" /> On this device for now
  </span>
);

const day = (d: Date | null) => d?.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) ?? "";

/** The foot of a note or connection: when it was made, and what can be done with it. */
export function SavedFoot({ what, saved, onEdit, onDelete }: { what: string; saved: { createdAt: Date | null; waiting: boolean }; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <button onClick={onEdit} className="font-medium text-amber-700 hover:underline dark:text-amber-400" aria-label={`Edit this ${what}`}>
        Edit
      </button>
      <DeleteButton what={what} onDelete={onDelete} />
      <span className="ml-auto text-xs text-stone-500">{saved.waiting ? <Waiting /> : day(saved.createdAt)}</span>
    </div>
  );
}

/** A saved note's words, tags and what can be done with it. */
export function NoteBody({ note, onEdit, onDelete, onTag }: { note: Note; onEdit: () => void; onDelete: () => void; onTag?: (tag: string) => void }) {
  return (
    <div className="space-y-2">
      <p className="leading-relaxed break-words whitespace-pre-wrap">{note.text}</p>
      <Tags tags={note.tags} onTag={onTag} />
      <SavedFoot what="note" saved={note} onEdit={onEdit} onDelete={onDelete} />
    </div>
  );
}
