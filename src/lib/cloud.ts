/**
 * Word cloud design and layout. The cloud is laid out once on a fixed-size canvas (in "design
 * units"), drawn on screen as a scaled SVG, and exported from the same layout, so the download
 * is exactly what you see.
 */

import { SITE, download, fileSlug } from "./export";

export type ThemeId = "parchment" | "candlelight" | "olive" | "sky" | "rose" | "ink";
export type ShapeId = "rectangle" | "circle" | "heart";
export type FontId = "serif" | "display" | "sans" | "hand";
export type CloudDesign = { theme: ThemeId; shape: ShapeId; font: FontId; vertical: boolean; count: number };

export const DEFAULT_DESIGN: CloudDesign = { theme: "parchment", shape: "rectangle", font: "display", vertical: false, count: 80 };

/**
 * Each theme: a background and four inks from strongest to softest. The biggest words get the
 * strongest ink, so color repeats what size already says and never carries meaning alone.
 * The softest ink keeps at least 4.5:1 contrast with its background.
 */
export const THEMES: Record<ThemeId, { name: string; bg: string; inks: [string, string, string, string]; caption: string }> = {
  parchment: { name: "Parchment", bg: "#fbf4e6", inks: ["#4a2e1a", "#8a5a16", "#8f5f17", "#7a6350"], caption: "#776251" },
  candlelight: { name: "Candlelight", bg: "#211912", inks: ["#f7d68f", "#e9b85c", "#d49a45", "#c4a07e"], caption: "#a89078" },
  olive: { name: "Olive grove", bg: "#f2f2e6", inks: ["#2f4a22", "#4f6b35", "#5c6a30", "#6e6248"], caption: "#6a6450" },
  sky: { name: "Morning sky", bg: "#eef3f8", inks: ["#1d3f66", "#2c5f94", "#3f6f9e", "#5d5f86"], caption: "#566577" },
  rose: { name: "Desert rose", bg: "#fbf0ec", inks: ["#6e2433", "#9a3d4e", "#a4535f", "#7f5d55"], caption: "#7a5f5b" },
  ink: { name: "Ink on paper", bg: "#ffffff", inks: ["#1c1612", "#3b2e26", "#5b4a3d", "#6b5747"], caption: "#776759" },
};

export const FONTS: Record<FontId, { name: string; family: string; weight: number }> = {
  display: { name: "Fraunces", family: '"Fraunces Variable", Georgia, serif', weight: 600 },
  serif: { name: "Literata", family: '"Literata Variable", Georgia, serif', weight: 600 },
  sans: { name: "Nunito Sans", family: '"Nunito Sans Variable", system-ui, sans-serif', weight: 700 },
  hand: { name: "Caveat", family: '"Caveat Variable", cursive', weight: 600 },
};

export const SHAPES: Record<ShapeId, { name: string; width: number; height: number; inside: (x: number, y: number) => boolean }> = {
  rectangle: { name: "Rectangle", width: 1200, height: 760, inside: () => true },
  circle: { name: "Circle", width: 1000, height: 1000, inside: (x, y) => (x - 0.5) ** 2 + (y - 0.5) ** 2 <= 0.25 },
  heart: {
    name: "Heart",
    width: 1100,
    height: 1000,
    // The classic heart curve (x² + y² − 1)³ − x²y³ ≤ 0, scaled to fill the box.
    inside: (x, y) => {
      const X = (x - 0.5) * 2.5;
      const Y = (0.58 - y) * 2.7;
      return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0;
    },
  },
};

/**
 * The outline of a shape as an SVG path in design units (none for the rectangle), traced from
 * its `inside` test by casting rays from the center, so it matches where words may go.
 */
export function shapePath(id: ShapeId): string | null {
  if (id === "rectangle") return null;
  const { width, height, inside } = SHAPES[id];
  const cx = 0.5, cy = id === "heart" ? 0.45 : 0.5;
  const pts: string[] = [];
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    let r = 0;
    while (r < 0.75 && inside(cx + r * Math.cos(a), cy + r * Math.sin(a))) r += 0.002;
    pts.push(`${((cx + r * Math.cos(a)) * width).toFixed(1)},${((cy + r * Math.sin(a)) * height).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

export type CloudWord = { word: string; value: number; detail: string };
export type Placed = CloudWord & { x: number; y: number; size: number; w: number; h: number; vertical: boolean; ink: string };
export type Layout = { width: number; height: number; placed: Placed[] };

let ctx: CanvasRenderingContext2D | null = null;
function measure(text: string, size: number, font: FontId) {
  if (typeof document !== "undefined") ctx ??= document.createElement("canvas").getContext("2d");
  const f = FONTS[font];
  if (!ctx) return text.length * size * 0.55;
  ctx.font = `${f.weight} ${size}px ${f.family}`;
  return ctx.measureText(text).width;
}

/** Same word, same orientation every time (so the cloud doesn't reshuffle as options change). */
const turned = (word: string) => [...word].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 3 === 0;

/** Wait until the cloud's font is loaded, so measurements match what is drawn. */
export async function fontReady(font: FontId) {
  const f = FONTS[font];
  if (font === "hand") await import("@fontsource-variable/caveat");
  try {
    await document.fonts.load(`${f.weight} 48px ${f.family}`);
  } catch {
    /* fall back to whatever the browser has */
  }
}

/**
 * Place words biggest first along a spiral from the shape's center; a word is kept where it
 * overlaps nothing and lies wholly inside the shape. Size follows the square root of the value,
 * so twice the value means twice the area.
 */
export function layoutCloud(words: CloudWord[], design: CloudDesign): Layout {
  const shape = SHAPES[design.shape];
  const { width, height } = shape;
  const theme = THEMES[design.theme];
  const list = [...words].sort((a, b) => b.value - a.value).slice(0, design.count);
  if (!list.length) return { width, height, placed: [] };
  const max = list[0].value;
  const cx = width / 2, cy = height * (design.shape === "heart" ? 0.45 : 0.5);
  const widths = new Map<string, number>(); // text width at size 100, measured once
  for (const w of list) widths.set(w.word, measure(w.word, 100, design.font));

  /** One layout pass with every size multiplied by `scale`. */
  const pass = (scale: number) => {
    const maxSize = (width / 13) * scale;
    const minSize = (width / 80) * Math.sqrt(scale);
    const placed: Placed[] = [];
    // Words keep a small margin from the outline, checked all along each edge (not only at the
    // corners), so no letter runs past a curve such as the heart's lobes or cleft.
    const inset = width * 0.012;
    const fits = (x: number, y: number, w: number, h: number) => {
      if (x < inset || y < inset || x + w > width - inset || y + h > height - inset) return false;
      if (design.shape !== "rectangle") {
        const x0 = x - inset, y0 = y - inset, W = w + 2 * inset, H = h + 2 * inset;
        const nx = Math.max(2, Math.ceil(W / 24)), ny = Math.max(2, Math.ceil(H / 24));
        for (let i = 0; i <= nx; i++)
          for (const py of [0, 1]) if (!shape.inside((x0 + (i / nx) * W) / width, (y0 + py * H) / height)) return false;
        for (let j = 1; j < ny; j++)
          for (const px of [0, 1]) if (!shape.inside((x0 + px * W) / width, (y0 + (j / ny) * H) / height)) return false;
      }
      return !placed.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y);
    };
    list.forEach((word, rank) => {
      const size = minSize + (maxSize - minSize) * Math.sqrt(word.value / max);
      const vertical = design.vertical && rank > 0 && turned(word.word);
      const tw = (widths.get(word.word)! * size) / 100 + size * 0.25;
      // A sideways word's box gets a little more breadth: drawn turned, its ascenders and
      // descenders reach further than a level word's line box, and touched its neighbors.
      const th = size * (design.font === "hand" ? 1.0 : vertical ? 1.24 : 1.12);
      const [w, h] = vertical ? [th, tw] : [tw, th];
      const ink = theme.inks[Math.min(3, Math.floor((4 * rank) / list.length))];
      // Step a fixed ~6 units along the spiral, so the outer turns are searched as finely as the center.
      for (let t = 0; t < 2000; t += Math.min(0.3, 6 / (2.4 * t + 6))) {
        const r = 2.4 * t;
        const x = cx + r * Math.cos(t) * (width / height) - w / 2;
        const y = cy + r * Math.sin(t) - h / 2;
        if (fits(x, y, w, h)) {
          placed.push({ ...word, x, y, w, h, size, vertical, ink });
          break;
        }
        if (r > Math.max(width, height)) break;
      }
    });
    return placed;
  };

  // Grow the words until the shape is full: keep the largest scale at which every word still
  // fits, so hearts and circles fill out to their outline whatever the font or word count, and
  // the cloud always shows as many words as the slider and the table say. If even the smallest
  // scale can't fit them all, keep the pass that placed the most.
  let placed = pass(0.7);
  let best = placed;
  if (placed.length === list.length) {
    for (const scale of [0.9, 1.15, 1.45, 1.8, 2.2]) {
      placed = pass(scale);
      if (placed.length < list.length) break;
      best = placed;
    }
  } else {
    for (const scale of [0.55, 0.42, 0.32, 0.25]) {
      placed = pass(scale);
      if (placed.length > best.length) best = placed;
      if (placed.length === list.length) break;
    }
  }
  return { width, height, placed: best };
}

// ---------------------------------------------------------------------------------------------
// Export

export type Caption = { title: string; subtitle: string };
const CAPTION_H = 110;

/** File names match the other exports: "scriptorian-<title>.png". */
export const fileName = (caption: Caption, ext: string) => `${fileSlug(caption.title)}.${ext}`;

/** A PNG at twice the design size, with the title and a small credit underneath. */
export async function exportPng(layout: Layout, design: CloudDesign, caption: Caption) {
  const theme = THEMES[design.theme], font = FONTS[design.font];
  await Promise.all([fontReady(design.font), fontReady("display"), fontReady("sans")]);
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = layout.width * scale;
  canvas.height = (layout.height + CAPTION_H) * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  c.fillStyle = theme.bg;
  c.fillRect(0, 0, layout.width, layout.height + CAPTION_H);
  const outline = shapePath(design.shape);
  if (outline) {
    c.globalAlpha = 0.07;
    c.fillStyle = theme.inks[0];
    c.fill(new Path2D(outline));
    c.globalAlpha = 1;
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const p of layout.placed) {
    c.save();
    c.translate(p.x + p.w / 2, p.y + p.h / 2);
    if (p.vertical) c.rotate(-Math.PI / 2);
    c.font = `${font.weight} ${p.size}px ${font.family}`;
    c.fillStyle = p.ink;
    c.fillText(p.word, 0, 0);
    c.restore();
  }
  c.fillStyle = theme.inks[0];
  c.font = `600 34px ${FONTS.display.family}`;
  c.fillText(caption.title, layout.width / 2, layout.height + 38);
  c.fillStyle = theme.caption;
  c.font = `500 20px ${FONTS.sans.family}`;
  c.fillText(`${caption.subtitle}  ·  ${SITE}`, layout.width / 2, layout.height + 78);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (blob) download(blob, fileName(caption, "png"));
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** An SVG (editable, scales to any size). It names the fonts; apps without them substitute similar ones. */
export function exportSvg(layout: Layout, design: CloudDesign, caption: Caption) {
  const theme = THEMES[design.theme], font = FONTS[design.font];
  const H = layout.height + CAPTION_H;
  const words = layout.placed
    .map((p) => {
      const cx = (p.x + p.w / 2).toFixed(1), cy = (p.y + p.h / 2).toFixed(1);
      const rot = p.vertical ? ` transform="rotate(-90 ${cx} ${cy})"` : "";
      return `<text x="${cx}" y="${cy}" font-size="${p.size.toFixed(1)}" fill="${p.ink}"${rot}>${xml(p.word)}</text>`;
    })
    .join("\n    ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${layout.width} ${H}" width="${layout.width}" height="${H}">
  <rect width="100%" height="100%" fill="${theme.bg}"/>
  ${shapePath(design.shape) ? `<path d="${shapePath(design.shape)}" fill="${theme.inks[0]}" opacity="0.07"/>` : ""}
  <g font-family='${font.family}' font-weight="${font.weight}" text-anchor="middle" dominant-baseline="central">
    ${words}
  </g>
  <text x="${layout.width / 2}" y="${layout.height + 38}" text-anchor="middle" dominant-baseline="central" font-family='${FONTS.display.family}' font-weight="600" font-size="34" fill="${theme.inks[0]}">${xml(caption.title)}</text>
  <text x="${layout.width / 2}" y="${layout.height + 78}" text-anchor="middle" dominant-baseline="central" font-family='${FONTS.sans.family}' font-size="20" fill="${theme.caption}">${xml(`${caption.subtitle}  ·  ${SITE}`)}</text>
</svg>`;
  download(new Blob([svg], { type: "image/svg+xml" }), fileName(caption, "svg"));
}

const KEY = "scriptorian.cloudDesign";
export function loadDesign(): CloudDesign {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved && saved.theme in THEMES && saved.shape in SHAPES && saved.font in FONTS) return { ...DEFAULT_DESIGN, ...saved };
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_DESIGN;
}
export function saveDesign(d: CloudDesign) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage unavailable */
  }
}
