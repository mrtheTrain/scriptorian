import type { MouseEvent } from "react";
import { setReadingPrefs, useReadingPrefs, type ReadingPrefs } from "../lib/readingPrefs";
import Sheet from "./Sheet";

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string, string?][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-stone-600 dark:text-stone-400">{label}</legend>
      <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-stone-100 p-1 dark:bg-stone-800">
        {options.map(([v, text, cls]) => (
          <button
            key={String(v)}
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-10 rounded-xl px-2 py-1.5 text-sm font-semibold ${cls ?? ""} ${
              value === v ? "bg-white text-amber-900 shadow-sm dark:bg-stone-950 dark:text-amber-200" : "text-stone-600 hover:bg-white/60 dark:text-stone-400 dark:hover:bg-stone-900/60"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** The reader's "Aa": text size, line spacing, and verses or paragraphs. Remembered on this device. */
export default function ReadingSettings({ onClose, onClickCapture }: { onClose: () => void; onClickCapture?: (e: MouseEvent) => void }) {
  const prefs = useReadingPrefs();
  return (
    <Sheet label="Reading settings" title="Reading settings" onClose={onClose} onClickCapture={onClickCapture} width="lg:w-[24rem]" bodyClassName="space-y-5 px-4 py-4">
      <Choice<ReadingPrefs["size"]>
        label="Text size"
        value={prefs.size}
        onChange={(size) => setReadingPrefs({ size })}
        options={[
          [0, "A", "font-scripture text-sm"],
          [1, "A", "font-scripture text-base"],
          [2, "A", "font-scripture text-lg"],
          [3, "A", "font-scripture text-xl"],
        ]}
      />
      <Choice<ReadingPrefs["spacing"]>
        label="Line spacing"
        value={prefs.spacing}
        onChange={(spacing) => setReadingPrefs({ spacing })}
        options={[
          [0, "Snug"],
          [1, "Easy"],
          [2, "Airy"],
        ]}
      />
      <Choice<ReadingPrefs["layout"]>
        label="Layout"
        value={prefs.layout}
        onChange={(layout) => setReadingPrefs({ layout })}
        options={[
          ["verses", "Verse by verse"],
          ["paragraphs", "Paragraphs"],
        ]}
      />
    </Sheet>
  );
}
