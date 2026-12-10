/**
 * Exports for the Insights pages: an image (PNG) of a chart with a caption, or a spreadsheet
 * (CSV, which Excel, Numbers and Google Sheets all open). html-to-image is loaded only when someone
 * downloads an image.
 */

export type Csv = { header: string[]; rows: (string | number)[][] };

/** Where the site lives, printed on every exported image. */
export const SITE = "scriptorian.web.app";
/** What an exported chart is counted from, unless an insight says otherwise. */
export const DEFAULT_SOURCE = "Counted from the text of the scriptures (public domain)";
/** The paper every image is printed on (stone-50), whatever the app's theme. */
export const PAPER = "#fbf7f0";

/** A file name from a title: "Names for Deity – Alma" -> "scriptorian-names-for-deity-alma". */
export const fileSlug = (title: string) =>
  `scriptorian-${title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70)}`;

/** Saves a file through a temporary link. */
export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const cell = (v: string | number) => {
  // Text a spreadsheet would run as a formula (=, +, @) is kept as text with a leading apostrophe.
  const s = typeof v === "string" && /^[=+@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV text: fields with commas, quotes or line breaks are quoted, with quotes doubled. */
export const csvText = (csv: Csv) => [csv.header, ...csv.rows].map((r) => r.map(cell).join(",")).join("\r\n");

/** Downloads a CSV (with a byte-order mark, so Excel reads accents and dashes correctly). */
export function downloadCsv(title: string, csv: Csv) {
  const text = csvText(csv);
  download(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }), `${fileSlug(title)}.csv`);
}

export type ImageCaption = { title: string; subtitle?: string; source?: string };

/**
 * A printable copy of `node`: the chart on paper with a title, subtitle and a credit line. It is
 * wrapped in `.export-paper`, which turns off dark mode and restores the light chart tokens, so the
 * image reads the same from either theme. Scrolling boxes are opened up so nothing is cut off.
 */
export function paperSheet(node: HTMLElement, caption: ImageCaption): HTMLElement {
  const el = (tag: string, className: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = className;
    if (text) e.textContent = text;
    return e;
  };
  const sheet = el("div", "export-paper bg-stone-50 p-8 font-sans text-stone-900");
  sheet.style.width = "max-content";
  sheet.style.minWidth = `${Math.max(node.offsetWidth, 420) + 64}px`;
  sheet.style.backgroundColor = PAPER;

  const head = el("div", "mb-4");
  head.append(el("div", "font-display text-2xl font-semibold leading-tight text-stone-900", caption.title));
  if (caption.subtitle) head.append(el("div", "mt-0.5 text-sm font-semibold text-stone-600", caption.subtitle));

  const body = el("div", "[&_.overflow-x-auto]:overflow-visible");
  body.append(copyWithState(node));

  const foot = el("div", "mt-4 flex items-baseline justify-between gap-6 border-t border-stone-300 pt-2 text-xs text-stone-600");
  foot.append(el("span", "", caption.source ?? DEFAULT_SOURCE), el("span", "font-semibold whitespace-nowrap", `Scriptorian · ${SITE}`));

  sheet.append(head, body, foot);
  return sheet;
}

/** A deep copy that keeps what React holds as properties rather than attributes (checkboxes, values). */
function copyWithState(node: HTMLElement): HTMLElement {
  const copy = node.cloneNode(true) as HTMLElement;
  const from = node.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
  const to = copy.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea");
  from.forEach((f, i) => {
    const t = to[i];
    if (!t) return;
    if (f instanceof HTMLInputElement && t instanceof HTMLInputElement) t.checked = f.checked;
    t.value = f.value;
  });
  copy.removeAttribute("id");
  return copy;
}

/** SVG styles that come from classes (Tailwind's fill-*, font-*, text-*) rather than attributes. */
const SVG_PROPS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "paint-order",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "letter-spacing",
  "text-anchor",
  "dominant-baseline",
  "text-transform",
  "visibility",
];

/**
 * html-to-image copies each HTML element's computed style but copies an <svg> as-is, so SVG content
 * styled by classes loses its styling (text falls back to black). Write the computed values inline.
 */
export function inlineSvgStyles(root: HTMLElement) {
  root.querySelectorAll<SVGElement>("svg, svg *").forEach((e) => {
    const cs = getComputedStyle(e);
    for (const p of SVG_PROPS) {
      const v = cs.getPropertyValue(p);
      if (v) e.style.setProperty(p, v);
    }
    if (cs.display === "none") e.style.display = "none";
  });
}

/** Downloads a PNG of `node` at twice its size, printed on paper with its caption and credit. */
export async function downloadImage(node: HTMLElement, caption: ImageCaption) {
  const { toBlob } = await import("html-to-image");
  const sheet = paperSheet(node, caption);
  // Laid out off screen (so the page doesn't flash light in dark mode), and captured in place.
  Object.assign(sheet.style, { position: "fixed", left: "-100000px", top: "0", zIndex: "-1" });
  document.body.append(sheet);
  try {
    await document.fonts?.ready;
    inlineSvgStyles(sheet);
    const blob = await toBlob(sheet, {
      pixelRatio: 2,
      backgroundColor: PAPER,
      cacheBust: true,
      style: { position: "static", left: "0", top: "0", zIndex: "auto", margin: "0" },
    });
    const name = caption.subtitle ? `${caption.title} ${caption.subtitle}` : caption.title;
    if (blob) download(blob, `${fileSlug(name)}.png`);
  } finally {
    sheet.remove();
  }
}
