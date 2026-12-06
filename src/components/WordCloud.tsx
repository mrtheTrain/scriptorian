import { useMemo, useState } from "react";
import { FONTS, THEMES, shapePath, type CloudDesign, type Layout, type Placed } from "../lib/cloud";

/**
 * Draws a laid-out cloud (src/lib/cloud.ts) as an SVG that scales to its container. Each word
 * is focusable and selectable; hovering or focusing shows its numbers.
 */
export default function WordCloud({
  layout,
  design,
  onSelect,
  label,
}: {
  layout: Layout;
  design: CloudDesign;
  onSelect: (word: string) => void;
  label: string;
}) {
  const [hover, setHover] = useState<Placed | null>(null);
  const theme = THEMES[design.theme];
  const font = FONTS[design.font];
  const { width, height, placed } = layout;
  const outline = useMemo(() => shapePath(design.shape), [design.shape]);

  return (
    <div className="relative mx-auto w-full overflow-hidden rounded-2xl shadow-inner" style={{ background: theme.bg, maxWidth: design.shape === "rectangle" ? undefined : 620 }}>
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full select-none" role="list" aria-label={label}>
        {outline && <path d={outline} fill={theme.inks[0]} opacity={0.07} aria-hidden />}
        {placed.map((p) => {
          const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
          return (
            <text
              key={p.word}
              role="listitem"
              tabIndex={0}
              aria-label={`${p.word}: ${p.detail}`}
              x={cx}
              y={cy}
              transform={p.vertical ? `rotate(-90 ${cx} ${cy})` : undefined}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={p.size}
              fontWeight={font.weight}
              fontFamily={font.family}
              fill={p.ink}
              onClick={() => onSelect(p.word)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(p.word))}
              onMouseEnter={() => setHover(p)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(p)}
              onBlur={() => setHover(null)}
              className="cursor-pointer outline-none transition-opacity hover:opacity-70 focus-visible:opacity-70"
              style={{ textDecoration: hover?.word === p.word ? "underline" : undefined }}
            >
              {p.word}
            </text>
          );
        })}
      </svg>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs shadow-lg dark:border-stone-700 dark:bg-stone-900"
          style={{ left: `${Math.min(Math.max(((hover.x + hover.w / 2) / width) * 100, 14), 86)}%`, top: `${(hover.y / height) * 100}%` }}
        >
          <div className="font-semibold text-stone-900 dark:text-stone-100">{hover.word}</div>
          <div className="whitespace-nowrap text-stone-600 dark:text-stone-400">{hover.detail}</div>
        </div>
      )}
    </div>
  );
}
