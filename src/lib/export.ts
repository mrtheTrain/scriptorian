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

/** `note` is a short line saying what the numbers measure, so a shared image can't be misread. */
export type ImageCaption = { title: string; subtitle?: string; note?: string; source?: string };

const el = (tag: string, className: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
};

/**
 * A printable copy of `node`: the chart on paper with a title, subtitle and a credit line. It is
 * wrapped in `.export-paper`, which turns off dark mode and restores the light chart tokens, so the
 * image reads the same from either theme. Scrolling boxes are opened up so nothing is cut off.
 */
export function paperSheet(node: HTMLElement, caption: ImageCaption): HTMLElement {
  const sheet = el("div", "export-paper bg-stone-50 p-8 font-sans text-stone-900");
  sheet.style.width = "max-content";
  sheet.style.minWidth = `${Math.max(node.offsetWidth, 420) + 64}px`;
  sheet.style.backgroundColor = PAPER;

  const head = el("div", "mb-4");
  head.append(el("div", "font-display text-2xl font-semibold leading-tight text-stone-900", caption.title));
  if (caption.subtitle) head.append(el("div", "mt-0.5 text-sm font-semibold text-stone-600", caption.subtitle));
  if (caption.note) head.append(el("div", "mt-1.5 max-w-2xl text-sm text-stone-700", caption.note));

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

// ---------------------------------------------------------------------------------------------
// Instagram card: a 4:5 portrait post, laid out at 540 × 675 and saved at 2x (1080 × 1350).

export const CARD = { width: 540, height: 675, pixelRatio: 2 };
const CARD_PAD = 28;
/** The width the chart is laid out at: narrow, so its type is large once the card is on a phone. */
export const CARD_CHART_WIDTH = CARD.width - 2 * CARD_PAD;
/** A chart taller than this share of its width-fitted size is shown from the top, not shrunk to illegibility. */
const MIN_SHRINK = 0.6;

export type CardFit = { scale: number; cropped: boolean; left: number; top: number };

/**
 * How a chart of natural size `w` × `h` sits in a box: shrunk to fit whole when that keeps it
 * readable, otherwise fitted to the width and shown from the top (the card then says it continues).
 */
export function fitCard(w: number, h: number, boxW: number, boxH: number): CardFit {
  const byWidth = Math.min(1, boxW / w);
  const whole = Math.min(byWidth, boxH / h);
  const cropped = whole < MIN_SHRINK * byWidth;
  const scale = cropped ? byWidth : whole;
  return { scale, cropped, left: Math.max(0, (boxW - w * scale) / 2), top: cropped ? 0 : Math.max(0, (boxH - h * scale) / 2) };
}

/** A plain-language description of a card, for the post's alt text. */
export function cardDescription(caption: ImageCaption, cropped = false) {
  return [
    `Chart: ${caption.title}${caption.subtitle ? `, ${caption.subtitle}` : ""}.`,
    caption.note,
    cropped && `It shows the top of the chart; the whole chart is at ${SITE}.`,
    `Source: ${caption.source ?? DEFAULT_SOURCE}. Made with Scriptorian (${SITE}).`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** The card: wordmark, title, scope and note, the chart fitted below, and the credit. Call `fit` once it is in the page. */
export function cardSheet(node: HTMLElement, caption: ImageCaption) {
  const sheet = el("div", "export-paper export-card flex flex-col bg-stone-50 font-sans text-stone-900");
  Object.assign(sheet.style, { width: `${CARD.width}px`, height: `${CARD.height}px`, padding: `${CARD_PAD}px`, boxSizing: "border-box", backgroundColor: PAPER });

  const head = el("div", "shrink-0");
  head.append(el("div", "text-[11px] font-bold tracking-[0.18em] text-amber-700 uppercase", "Scriptorian"));
  head.append(el("div", "mt-1 font-display text-[28px] font-semibold leading-tight text-stone-900", caption.title));
  if (caption.subtitle) head.append(el("div", "mt-0.5 text-[15px] font-semibold text-stone-600", caption.subtitle));
  if (caption.note) head.append(el("div", "mt-2 text-[13px] leading-snug text-stone-700", caption.note));

  const box = el("div", "relative mt-4 min-h-0 flex-1 overflow-hidden");
  const inner = el("div", "absolute [&_.overflow-x-auto]:overflow-visible");
  Object.assign(inner.style, { width: `${CARD_CHART_WIDTH}px`, left: "0", top: "0", transformOrigin: "top left" });
  inner.append(copyWithState(node));
  box.append(inner);

  const foot = el("div", "mt-3 flex shrink-0 items-baseline justify-between gap-4 border-t border-stone-300 pt-2 text-[10.5px] text-stone-600");
  foot.append(el("span", "", caption.source ?? DEFAULT_SOURCE), el("span", "font-semibold whitespace-nowrap", SITE));
  sheet.append(head, box, foot);

  const fit = (): CardFit => {
    const w = Math.max(CARD_CHART_WIDTH, inner.scrollWidth), h = inner.scrollHeight;
    const f = fitCard(w, h, box.clientWidth, box.clientHeight);
    Object.assign(inner.style, { width: `${w}px`, transform: `scale(${f.scale})`, left: `${f.left}px`, top: `${f.top}px` });
    if (f.cropped) {
      const fade = el("div", "absolute inset-x-0 bottom-0 flex h-24 items-end justify-center pb-1 text-[12px] font-semibold text-stone-700");
      fade.style.backgroundImage = `linear-gradient(to bottom, transparent, ${PAPER} 70%)`;
      fade.textContent = `The whole chart: ${SITE}`;
      box.append(fade);
    }
    return f;
  };
  return { sheet, fit };
}

/** Downloads the 1080 × 1350 card and returns its description, for alt text. */
export async function downloadCard(node: HTMLElement, caption: ImageCaption): Promise<string> {
  const { toBlob } = await import("html-to-image");
  const { sheet, fit } = cardSheet(node, caption);
  Object.assign(sheet.style, { position: "fixed", left: "-100000px", top: "0", zIndex: "-1" });
  document.body.append(sheet);
  try {
    await document.fonts?.ready;
    inlineSvgStyles(sheet);
    const { cropped } = fit();
    const blob = await toBlob(sheet, {
      width: CARD.width,
      height: CARD.height,
      pixelRatio: CARD.pixelRatio,
      backgroundColor: PAPER,
      cacheBust: true,
      style: { position: "static", left: "0", top: "0", zIndex: "auto", margin: "0" },
    });
    const name = caption.subtitle ? `${caption.title} ${caption.subtitle}` : caption.title;
    if (blob) download(blob, `${fileSlug(name)}-instagram.png`);
    return cardDescription(caption, cropped);
  } finally {
    sheet.remove();
  }
}

// ---------------------------------------------------------------------------------------------
// A verse to share: the same 4:5 card, with the verse set in the scripture type.

export type VerseShare = {
  /** The verse, exactly as in the data. */
  text: string;
  /** "Alma 32:21". */
  reference: string;
  /** A small label above the verse ("Today's verse"). */
  label?: string;
  /** The verse's place in the app, "/bofm/alma/32#v21". */
  path: string;
};

/** The address of a verse on the site. */
export const verseUrl = (v: VerseShare) => `https://${SITE}${v.path}`;

/** What a shared post or message says: the verse in quotation marks, its reference, and the link. */
export const verseShareText = (v: VerseShare) => `“${v.text}” (${v.reference})\n${verseUrl(v)}`;

/** The card's alt text: what it shows, word for word. */
export const verseAltText = (v: VerseShare) => `${v.label ? `${v.label}: ` : ""}${v.reference}. “${v.text}” From Scriptorian (${SITE}).`;

/** Type sizes the verse is tried at, largest first, until it fits the card. */
export const VERSE_SIZES = [34, 31, 28, 26, 24, 22, 20, 18, 17, 16];

/** The verse card; call `fit` once it is in the page to settle the type size. */
export function verseCardSheet(v: VerseShare) {
  const sheet = el("div", "export-paper export-card flex flex-col bg-stone-50 font-sans text-stone-900");
  Object.assign(sheet.style, { width: `${CARD.width}px`, height: `${CARD.height}px`, padding: `${CARD_PAD + 8}px`, boxSizing: "border-box", backgroundColor: PAPER });

  const head = el("div", "shrink-0 text-[11px] font-bold tracking-[0.18em] text-amber-700 uppercase", v.label ? `Scriptorian · ${v.label}` : "Scriptorian");
  const box = el("div", "flex min-h-0 flex-1 flex-col justify-center overflow-hidden");
  const mark = el("div", "font-display leading-none text-amber-600", "“");
  Object.assign(mark.style, { fontSize: "72px", height: "40px" });
  const quote = el("p", "font-scripture text-stone-800");
  quote.textContent = v.text;
  const ref = el("p", "mt-5 font-display text-[22px] font-semibold text-stone-700", `— ${v.reference}`);
  box.append(mark, quote, ref);

  const foot = el("div", "mt-3 flex shrink-0 items-baseline justify-between gap-4 border-t border-stone-300 pt-2 text-[10.5px] text-stone-600");
  foot.append(el("span", "", "Scripture text is in the public domain"), el("span", "font-semibold whitespace-nowrap", SITE));
  sheet.append(head, box, foot);

  const fit = () => {
    for (const size of VERSE_SIZES) {
      Object.assign(quote.style, { fontSize: `${size}px`, lineHeight: "1.5" });
      if (box.scrollHeight <= box.clientHeight) return size;
    }
    return VERSE_SIZES[VERSE_SIZES.length - 1];
  };
  return { sheet, fit };
}

/** The verse card as a 1080 × 1350 PNG. */
export async function verseCardBlob(v: VerseShare): Promise<Blob | null> {
  const { toBlob } = await import("html-to-image");
  const { sheet, fit } = verseCardSheet(v);
  Object.assign(sheet.style, { position: "fixed", left: "-100000px", top: "0", zIndex: "-1" });
  document.body.append(sheet);
  try {
    await document.fonts?.ready;
    fit();
    return await toBlob(sheet, {
      width: CARD.width,
      height: CARD.height,
      pixelRatio: CARD.pixelRatio,
      backgroundColor: PAPER,
      cacheBust: true,
      style: { position: "static", left: "0", top: "0", zIndex: "auto", margin: "0" },
    });
  } finally {
    sheet.remove();
  }
}

/** The card's file name: "scriptorian-alma-32-21.png". */
export const verseFileName = (v: VerseShare) => `${fileSlug(v.reference)}.png`;
