import { useEffect, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { closeVerses, findItems } from "../../lib/findItems";
import { canSave, ITEM_KIND, itemLabel, MAX_ITEMS, MAX_TEXT, parseItem, sameItem, type Connection, type ConnectionDraft } from "../../lib/notebook";
import { loadVerseIndex } from "../../lib/stats";
import { useAsync } from "../../lib/useAsync";
import { ItemView } from "./Items";
import { SavedFoot } from "./NoteEditor";
import TagField from "./TagField";
import { field, primary, quiet, Tags } from "./shared";

const chip = "inline-flex items-center gap-1 rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800";

const VOLUME: Record<string, string> = { ot: "Old Testament", nt: "New Testament", bofm: "Book of Mormon", dc: "D&C", pgp: "Pearl of Great Price" };
/** What a choice is, beside its label: a word, a name, and whose name it is when several share it. */
const kindOf = (item: string) => {
  const i = parseItem(item);
  if (!i || i.kind === "verse") return "";
  return i.kind === "name" && i.volume ? `name, ${VOLUME[i.volume] ?? i.volume}` : ITEM_KIND[i.kind].toLowerCase();
};

/** Things to add, each a button. */
function Choices({ label, items, onAdd }: { label: string; items: string[]; onAdd: (item: string) => void }) {
  const index = useAsync(loadVerseIndex, []);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <button key={item} type="button" onClick={() => onAdd(item)} aria-label={`Add ${[itemLabel(item, index.data), kindOf(item)].filter(Boolean).join(", ")}`} className={chip}>
          <Plus aria-hidden className="size-3.5 text-amber-700 dark:text-amber-400" />
          {itemLabel(item, index.data)}
          {kindOf(item) && <span className="text-xs text-stone-500">{kindOf(item)}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Putting a connection together: the things in it, more to add (typed, or verses close to those already here),
 * and the reader's words about why they belong together.
 */
export function ConnectionEditor({
  value,
  known,
  saveLabel = "Save connection",
  onChange,
  onSave,
  onCancel,
  canSaveNow = true,
}: {
  value: ConnectionDraft;
  known: string[];
  saveLabel?: string;
  onChange: (next: ConnectionDraft) => void;
  onSave: () => void;
  onCancel?: () => void;
  /** False while signed out: gathering is open to everyone, saving needs an account. */
  canSaveNow?: boolean;
}) {
  const [typed, setTyped] = useState("");
  const [asked, setAsked] = useState("");
  // Look once the reader pauses.
  useEffect(() => {
    const t = setTimeout(() => setAsked(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);
  const found = useAsync(() => findItems(asked), [asked]);
  const close = useAsync(() => closeVerses(value.items).catch(() => []), [value.items.join("|")]);
  const index = useAsync(loadVerseIndex, []);
  const has = (item: string) => value.items.some((i) => sameItem(i, item));
  const full = value.items.length >= MAX_ITEMS;
  const add = (item: string) => {
    if (!full && !has(item)) onChange({ ...value, items: [...value.items, item] });
    setTyped("");
    setAsked("");
  };
  const choices = (asked && typed.trim() ? found.data?.items : undefined)?.filter((i) => !has(i)) ?? [];

  /** Enter in the search box adds the first match, and never saves an unfinished connection. */
  const submitFind = (e: FormEvent) => {
    e.preventDefault();
    if (choices[0]) add(choices[0]);
  };

  return (
    <div className="space-y-4">
      {value.items.length > 0 && (
        <ul aria-label="In this connection" className="divide-y divide-stone-100 rounded-xl border border-stone-200 px-3 dark:divide-stone-800 dark:border-stone-700">
          {value.items.map((item) => (
            <li key={item} className="flex items-start justify-between gap-2 py-2.5">
              <ItemView item={item} />
              <button
                type="button"
                onClick={() => onChange({ ...value, items: value.items.filter((i) => i !== item) })}
                aria-label={`Take out ${itemLabel(item, index.data)}`}
                className="-mt-0.5 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-full text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {full ? (
        <p className="text-sm text-stone-600 dark:text-stone-400">That's {MAX_ITEMS} things, as many as one connection holds.</p>
      ) : (
        <form onSubmit={submitFind} className="space-y-2">
          <label className="block text-sm font-semibold">
            Add a verse, a word or a name
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Alma 32:21, faith, Moroni" autoComplete="off" className={`${field} mt-1 font-normal`} />
          </label>
          <div aria-live="polite" className="empty:hidden">
            {choices.length > 0 && <Choices label="Matches" items={choices} onAdd={add} />}
            {asked && typed.trim() && !found.loading && !choices.length && (
              <p className="text-sm text-stone-600 dark:text-stone-400">
                {found.data?.items.length ? "That's already here." : (found.data?.hint ?? `Nothing found for “${asked}”. Try a reference like Alma 32:21, one word, or a name.`)}
              </p>
            )}
          </div>
          {!typed.trim() && close.data && close.data.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-stone-500">Close to what you have, by shared words or meaning:</p>
              <Choices label="Verses close to these" items={close.data} onAdd={add} />
            </div>
          )}
        </form>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSaveNow && canSave(value)) onSave();
        }}
        className="space-y-3"
      >
        <label className="block text-sm font-semibold">
          Why do these belong together?
          <textarea
            value={value.text}
            onChange={(e) => onChange({ ...value, text: e.target.value })}
            maxLength={MAX_TEXT}
            rows={4}
            placeholder="What you see when you set them side by side"
            className={`${field} mt-1 leading-relaxed font-normal`}
          />
        </label>
        <TagField value={value.tags} known={known} onChange={(tags) => onChange({ ...value, tags })} />
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!canSaveNow || !canSave(value)} className={primary}>
            {saveLabel}
          </button>
          {onCancel && (
            <button type="button" onClick={onCancel} className={quiet}>
              Cancel
            </button>
          )}
          {value.items.length < 2 && <span className="text-sm text-stone-600 dark:text-stone-400">{value.items.length ? "Add one more thing to connect." : "Add two or more things to connect."}</span>}
        </div>
      </form>
    </div>
  );
}

/** A saved connection: its things, the reader's words, and what can be done with it. Edits in place. */
export function ConnectionView({ connection, known, onSave, onDelete, onTag }: { connection: Connection; known: string[]; onSave: (c: ConnectionDraft) => void; onDelete: () => void; onTag?: (tag: string) => void }) {
  const [editing, setEditing] = useState<ConnectionDraft | null>(null);
  if (editing)
    return (
      <ConnectionEditor
        value={editing}
        known={known}
        saveLabel="Save changes"
        onChange={setEditing}
        onSave={() => (onSave(editing), setEditing(null))}
        onCancel={() => setEditing(null)}
      />
    );
  return (
    <div className="space-y-2.5">
      {connection.text && <p className="leading-relaxed break-words whitespace-pre-wrap">{connection.text}</p>}
      <ul className="space-y-2 border-l-2 border-amber-300 pl-3 dark:border-amber-800">
        {connection.items.map((item) => (
          <li key={item}>
            <ItemView item={item} />
          </li>
        ))}
      </ul>
      <Tags tags={connection.tags} onTag={onTag} />
      <SavedFoot what="connection" saved={connection} onEdit={() => setEditing({ items: connection.items, text: connection.text, tags: connection.tags })} onDelete={onDelete} />
    </div>
  );
}
