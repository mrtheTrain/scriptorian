import { type MouseEvent } from "react";
import { useAuth } from "../../lib/auth";
import { EMPTY, setGathering, useGathering } from "../../lib/drafts";
import { allTags, saveConnection, useNotebook } from "../../lib/notebook";
import Sheet from "../Sheet";
import { ConnectionEditor } from "./ConnectionEditor";
import { DeleteButton, SignInFirst } from "./shared";

/** The connection being gathered, ready to add to, explain and save. In a panel beside the text, or on its own page. */
export function Finish({ onSaved, onLeave }: { onSaved: () => void; onLeave: () => void }) {
  const { user } = useAuth();
  const notebook = useNotebook(user?.uid);
  const gathering = useGathering();
  const save = () => {
    if (!user) return;
    saveConnection(user.uid, gathering).catch(() => setGathering(gathering)); // refused by the server: gathered again
    setGathering(EMPTY);
    onSaved();
  };
  return (
    <div className="space-y-4">
      {!user && <SignInFirst>Gather as much as you like. To save the connection, sign in: it is kept in your account, where only you can see it.</SignInFirst>}
      <ConnectionEditor value={gathering} known={notebook ? allTags(notebook).map(([t]) => t) : []} onChange={setGathering} onSave={save} canSaveNow={Boolean(user)} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-stone-100 pt-3 text-sm dark:border-stone-800">
        <button onClick={onLeave} className="font-medium text-amber-700 hover:underline dark:text-amber-400">
          Keep looking
        </button>
        {gathering.items.length > 0 && (
          <DeleteButton what="unfinished connection" onDelete={() => (setGathering(EMPTY), onLeave())} />
        )}
      </div>
    </div>
  );
}

export default function ConnectPanel({ onClose, onClickCapture }: { onClose: () => void; onClickCapture?: (e: MouseEvent) => void }) {
  return (
    <Sheet
      label="A connection"
      title="A connection"
      onClose={onClose}
      onClickCapture={onClickCapture}
      footer={<p className="text-xs text-stone-500">What you gather stays here while you look elsewhere: choose Connect beside any verse, word or name.</p>}
    >
      <Finish onSaved={onClose} onLeave={onClose} />
    </Sheet>
  );
}
