import { useState } from "react";
import { parseTags } from "../../lib/notebook";
import { field } from "./shared";

/** Tags typed with commas between, and the reader's own tags to tap. */
export default function TagField({ value, known, onChange }: { value: string[]; known: string[]; onChange: (tags: string[]) => void }) {
  const [typed, setTyped] = useState(value.join(", "));
  const set = (s: string) => {
    setTyped(s);
    onChange(parseTags(s, known));
  };
  // The unfinished last word narrows what's offered: "fa" offers "faith".
  const last = typed.slice(typed.lastIndexOf(",") + 1).trim().toLowerCase();
  const has = new Set(value.map((t) => t.toLowerCase()));
  const rest = known.filter((t) => !has.has(t.toLowerCase()));
  const narrowed = last ? rest.filter((t) => t.toLowerCase().includes(last)) : [];
  const offered = (narrowed.length ? narrowed : rest).slice(0, 6);
  const add = (t: string) => set([...value.filter((x) => !(narrowed.includes(t) && x.toLowerCase() === last)), t].join(", ") + ", ");
  return (
    <div>
      <label className="block text-sm font-semibold">
        Tags <span className="font-normal text-stone-500">(optional, with commas between)</span>
        <input value={typed} onChange={(e) => set(e.target.value)} placeholder="faith, temple" autoCapitalize="none" className={`${field} mt-1 font-normal`} />
      </label>
      {offered.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Your tags">
          {offered.map((t) => (
            <button key={t} type="button" onClick={() => add(t)} className="rounded-full border border-stone-300 px-2.5 py-0.5 text-xs font-medium hover:border-amber-400 hover:bg-amber-50 dark:border-stone-700 dark:hover:bg-stone-800">
              + {t}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
