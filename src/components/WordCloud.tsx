import { useEffect, useMemo, useRef, useState } from "react";

export type CloudWord = { word: string; value: number; detail: string };
type Placed = CloudWord & { x: number; y: number; size: number; w: number; h: number };

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
let ctx: CanvasRenderingContext2D | null = null;
const measure = (text: string, size: number) => {
  ctx ??= document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * size * 0.55;
  ctx.font = `600 ${size}px ${FONT}`;
  return ctx.measureText(text).width;
};

/**
 * Lay words out from the center along an Archimedean spiral, biggest first, skipping any that
 * would overlap a placed word or leave the box. Size follows the square root of the value, so a
 * word twice as common has twice the area, not twice the height.
 */
function layout(words: CloudWord[], width: number, height: number): Placed[] {
  if (!words.length || width < 50) return [];
  const max = Math.max(...words.map((w) => w.value));
  const maxSize = Math.min(54, Math.max(24, width / 13));
  const minSize = width < 500 ? 11 : 12;
  const placed: Placed[] = [];
  const pad = 2;
  const ratio = width / height;
  for (const word of [...words].sort((a, b) => b.value - a.value)) {
    const size = Math.round(minSize + (maxSize - minSize) * Math.sqrt(word.value / max));
    const w = measure(word.word, size) + pad * 2;
    const h = size * 1.05 + pad * 2;
    for (let t = 0; t < 600; t += 0.25) {
      const r = 2.2 * t;
      const x = width / 2 + r * Math.cos(t) * Math.min(ratio, 2.2) - w / 2;
      const y = height / 2 + r * Math.sin(t) - h / 2;
      if (x < 0 || y < 0 || x + w > width || y + h > height) {
        if (r > Math.max(width, height)) break;
        continue;
      }
      if (placed.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y)) continue;
      placed.push({ ...word, x, y, size, w, h });
      break;
    }
  }
  return placed;
}

export default function WordCloud({ words, onSelect, label }: { words: CloudWord[]; onSelect: (word: string) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<Placed | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = Math.round(Math.max(260, Math.min(480, width * 0.62)));
  const placed = useMemo(() => layout(words, width, height), [words, width, height]);
  const max = placed[0]?.value ?? 1;

  return (
    <div ref={box} className="relative w-full select-none" style={{ height }}>
      {width > 0 && (
        <svg width={width} height={height} role="list" aria-label={label} className="overflow-visible">
          {placed.map((p) => {
            const strong = p.value / max > 0.25;
            return (
              <text
                key={p.word}
                role="listitem"
                tabIndex={0}
                aria-label={`${p.word}: ${p.detail}`}
                x={p.x + p.w / 2}
                y={p.y + p.h / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={p.size}
                fontWeight={600}
                fontFamily={FONT}
                onClick={() => onSelect(p.word)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(p.word))}
                onMouseEnter={() => setHover(p)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(p)}
                onBlur={() => setHover(null)}
                className={`cursor-pointer outline-none transition-colors hover:fill-amber-600 focus-visible:fill-amber-600 dark:hover:fill-amber-400 dark:focus-visible:fill-amber-400 ${
                  strong ? "fill-stone-900 dark:fill-stone-100" : "fill-stone-500 dark:fill-stone-400"
                }`}
              >
                {p.word}
              </text>
            );
          })}
        </svg>
      )}
      {hover && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs shadow-lg dark:border-stone-700 dark:bg-stone-900"
          style={{ left: Math.min(Math.max(hover.x + hover.w / 2, 70), width - 70), top: hover.y - 4 }}
        >
          <div className="font-semibold text-stone-900 dark:text-stone-100">{hover.word}</div>
          <div className="text-stone-600 dark:text-stone-400">{hover.detail}</div>
        </div>
      )}
      {width > 0 && placed.length < words.length && (
        <p className="absolute -bottom-6 right-0 text-xs text-stone-400">
          Showing the top {placed.length} of {words.length}; the table below has more.
        </p>
      )}
    </div>
  );
}
