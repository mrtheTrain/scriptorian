import { useState, type ReactNode } from "react";
import { FONTS, SHAPES, THEMES, exportPng, exportSvg, type Caption, type CloudDesign, type FontId, type Layout, type ShapeId, type ThemeId } from "../lib/cloud";

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

const pill = (active: boolean) =>
  `rounded-full border px-3 py-1 text-sm transition-colors ${
    active ? "border-amber-500 bg-amber-100 font-semibold text-amber-900 dark:border-amber-500 dark:bg-amber-900/40 dark:text-amber-100" : "border-stone-200 bg-white hover:border-amber-300 dark:border-stone-700 dark:bg-stone-900 dark:hover:border-amber-700"
  }`;

/** Shape icons drawn small, so the choice is visible before it's made. */
function ShapeIcon({ shape }: { shape: ShapeId }) {
  const common = { className: "size-4", viewBox: "0 0 20 20", fill: "currentColor", "aria-hidden": true } as const;
  if (shape === "circle") return <svg {...common}><circle cx="10" cy="10" r="8" /></svg>;
  if (shape === "heart") return <svg {...common}><path d="M10 17.5S2 12.6 2 7.2C2 4.8 3.9 3 6.1 3c1.6 0 3 .9 3.9 2.2C10.9 3.9 12.3 3 13.9 3 16.1 3 18 4.8 18 7.2c0 5.4-8 10.3-8 10.3z" /></svg>;
  return <svg {...common}><rect x="2" y="5" width="16" height="10" rx="2" /></svg>;
}

/** Controls for the cloud's look, and downloads. */
export default function CloudDesigner({
  design,
  onChange,
  layout,
  caption,
  available,
}: {
  design: CloudDesign;
  onChange: (d: CloudDesign) => void;
  layout: Layout | null;
  caption: Caption;
  available: number;
}) {
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CloudDesign>(k: K, v: CloudDesign[K]) => onChange({ ...design, [k]: v });
  const shown = Math.min(design.count, available);

  return (
    <div className="space-y-4 rounded-2xl border border-stone-200 bg-white/70 p-4 dark:border-stone-800 dark:bg-stone-900/70">
      <Group label="Theme">
        {(Object.keys(THEMES) as ThemeId[]).map((id) => {
          const t = THEMES[id];
          return (
            <button key={id} role="radio" aria-checked={design.theme === id} onClick={() => set("theme", id)} className={`${pill(design.theme === id)} flex items-center gap-2 pl-1.5`}>
              <span aria-hidden className="flex h-5 w-8 items-center justify-center rounded-full border border-black/10 text-[10px] font-bold" style={{ background: t.bg, color: t.inks[0] }}>
                Aa
              </span>
              {t.name}
            </button>
          );
        })}
      </Group>
      <div className="grid gap-4 sm:grid-cols-2">
        <Group label="Shape">
          {(Object.keys(SHAPES) as ShapeId[]).map((id) => (
            <button key={id} role="radio" aria-checked={design.shape === id} onClick={() => set("shape", id)} className={`${pill(design.shape === id)} flex items-center gap-1.5`}>
              <ShapeIcon shape={id} />
              {SHAPES[id].name}
            </button>
          ))}
        </Group>
        <Group label="Lettering">
          {(Object.keys(FONTS) as FontId[]).map((id) => (
            <button key={id} role="radio" aria-checked={design.font === id} onClick={() => set("font", id)} className={pill(design.font === id)} style={{ fontFamily: FONTS[id].family }}>
              {FONTS[id].name}
            </button>
          ))}
        </Group>
      </div>
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-stone-500">
            Words: {shown}
          </span>
          {/* Step 1 so the slider can reach every count up to what the chapter has (a step of 5
              snapped 27 to 25); below 20 words there is nothing to choose. */}
          <input
            type="range"
            min={Math.min(20, available)}
            max={Math.min(150, available)}
            step={1}
            value={shown}
            disabled={available <= 20}
            aria-valuetext={`${shown} words`}
            onChange={(e) => set("count", Number(e.target.value))}
            className="w-full accent-amber-600"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={design.vertical} onChange={(e) => set("vertical", e.target.checked)} className="size-4 accent-amber-600" />
          Turn some words sideways
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4 dark:border-stone-800">
        <button
          disabled={!layout || busy}
          onClick={async () => {
            if (!layout) return;
            setBusy(true);
            try {
              await exportPng(layout, design, caption);
            } finally {
              setBusy(false);
            }
          }}
          className="rounded-full bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50 dark:bg-amber-500 dark:text-stone-950 dark:hover:bg-amber-400"
        >
          {busy ? "Preparing…" : "Download image (PNG)"}
        </button>
        <button
          disabled={!layout}
          onClick={() => layout && exportSvg(layout, design, caption)}
          className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          Download SVG
        </button>
        <span className="text-xs text-stone-500">PNG for sharing and printing; SVG to edit or enlarge.</span>
      </div>
    </div>
  );
}
