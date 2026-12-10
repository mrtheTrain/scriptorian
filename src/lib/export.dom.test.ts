// @vitest-environment jsdom
/** Exported images: printed on paper with a caption, whatever the app's theme. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { CARD, CARD_CHART_WIDTH, DEFAULT_SOURCE, PAPER, SITE, cardDescription, cardSheet, downloadCard, downloadImage, fitCard, inlineSvgStyles, paperSheet, verseAltText, verseCardBlob, verseCardSheet, verseFileName, verseShareText } from "./export";

const toBlob = vi.fn(async (_node: HTMLElement, _options: object) => new Blob(["png"], { type: "image/png" }));
vi.mock("html-to-image", () => ({ toBlob: (node: HTMLElement, options: object) => toBlob(node, options) }));

function chart() {
  const node = document.createElement("div");
  node.innerHTML = `<label><input type="checkbox"> Show numbers</label>
    <svg viewBox="0 0 10 10"><text class="ink" x="1" y="5">Nephi</text></svg>`;
  document.body.append(node);
  return node;
}

afterEach(() => {
  document.body.innerHTML = "";
  document.head.innerHTML = "";
  toBlob.mockClear();
});

describe("paperSheet", () => {
  it("prints the title, scope and credit on paper", () => {
    const sheet = paperSheet(chart(), { title: "People & places", subtitle: "Book of Mormon" });
    expect(sheet.classList).toContain("export-paper");
    expect(sheet.style.backgroundColor).not.toBe("");
    const text = sheet.textContent ?? "";
    expect(text).toContain("People & places");
    expect(text).toContain("Book of Mormon");
    expect(text).toContain(DEFAULT_SOURCE);
    expect(text).toContain(SITE);
    expect(text).toContain("Nephi");
  });

  it("uses an insight's own source line when it has one", () => {
    const sheet = paperSheet(chart(), { title: "Names", source: "Easton's Bible Dictionary (1893)" });
    expect(sheet.textContent).toContain("Easton's Bible Dictionary (1893)");
    expect(sheet.textContent).not.toContain(DEFAULT_SOURCE);
  });

  it("copies the chart with its current state and leaves the page alone", () => {
    const node = chart();
    node.querySelector("input")!.checked = true;
    const sheet = paperSheet(node, { title: "Names for Deity" });
    expect(sheet.querySelector("input")!.checked).toBe(true);
    expect(sheet.contains(node)).toBe(false);
    expect(document.body.contains(node)).toBe(true);
  });
});

describe("inlineSvgStyles", () => {
  it("writes class-based SVG paint inline, since html-to-image copies an <svg> as-is", () => {
    const style = document.createElement("style");
    style.textContent = ".ink { fill: rgb(42, 33, 27); }";
    document.head.append(style);
    const node = chart();
    inlineSvgStyles(node);
    expect(node.querySelector("text")!.style.getPropertyValue("fill")).toBe("rgb(42, 33, 27)");
  });
});

describe("downloadImage", () => {
  it("captures a paper copy at 2x on the paper color, then removes it", async () => {
    const created = vi.fn(() => "blob:png");
    Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() });
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    await downloadImage(chart(), { title: "Mirror map", subtitle: "Alma 36" });
    expect(toBlob).toHaveBeenCalledTimes(1);
    const [node, options] = toBlob.mock.calls[0] as [HTMLElement, { pixelRatio: number; backgroundColor: string; style: { position: string } }];
    expect(node.classList).toContain("export-paper");
    expect(options.pixelRatio).toBe(2);
    expect(options.backgroundColor).toBe(PAPER);
    expect(options.style.position).toBe("static");
    expect(document.querySelector(".export-paper")).toBeNull();
    expect(names).toEqual(["scriptorian-mirror-map-alma-36.png"]);
    click.mockRestore();
  });
});

describe("Instagram card", () => {
  it("is 1080 × 1350 (4:5) once saved", () => {
    expect(CARD.width * CARD.pixelRatio).toBe(1080);
    expect(CARD.height * CARD.pixelRatio).toBe(1350);
  });

  it("shrinks a chart to fit whole when it stays readable, centered", () => {
    const f = fitCard(484, 600, 484, 500);
    expect(f.cropped).toBe(false);
    expect(f.scale).toBeCloseTo(500 / 600);
    expect(f.left).toBeCloseTo((484 - 484 * f.scale) / 2);
  });

  it("never enlarges a chart beyond its own size", () => {
    expect(fitCard(300, 200, 484, 500).scale).toBe(1);
  });

  it("shows a very tall chart from the top at full width instead of shrinking it to illegibility", () => {
    const f = fitCard(484, 2700, 484, 500);
    expect(f).toEqual({ scale: 1, cropped: true, left: 0, top: 0 });
  });

  it("fits a too-wide chart to the width", () => {
    const f = fitCard(968, 400, 484, 500);
    expect(f.scale).toBeCloseTo(0.5);
    expect(f.cropped).toBe(false);
  });

  it("describes itself in plain words for alt text, saying when it shows only part", () => {
    const caption = { title: "Names for Deity", note: "Uses per 10,000 words in each book." };
    expect(cardDescription(caption)).toBe(
      `Chart: Names for Deity. Uses per 10,000 words in each book. Source: ${DEFAULT_SOURCE}. Made with Scriptorian (${SITE}).`,
    );
    expect(cardDescription({ ...caption, subtitle: "Alma" }, true)).toContain(`Names for Deity, Alma. Uses per 10,000 words in each book. It shows the top of the chart; the whole chart is at ${SITE}.`);
  });

  it("carries the wordmark, title, scope, note and credit, with the chart laid out narrow", () => {
    const { sheet } = cardSheet(chart(), { title: "People & places", subtitle: "Book of Mormon", note: "Bigger shapes: more verses." });
    expect(sheet.classList).toContain("export-paper");
    expect(sheet.classList).toContain("export-card");
    expect(sheet.style.width).toBe(`${CARD.width}px`);
    expect(sheet.style.height).toBe(`${CARD.height}px`);
    const text = sheet.textContent ?? "";
    for (const t of ["Scriptorian", "People & places", "Book of Mormon", "Bigger shapes: more verses.", DEFAULT_SOURCE, SITE, "Nephi"]) expect(text).toContain(t);
    expect(sheet.querySelector<HTMLElement>(`[style*="width: ${CARD_CHART_WIDTH}px"]`)).not.toBeNull();
  });

  it("downloads at the card size and returns the alt text", async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:png"), revokeObjectURL: vi.fn() });
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    const alt = await downloadCard(chart(), { title: "Word web", subtitle: "faith" });
    const options = toBlob.mock.calls[0][1] as { width: number; height: number; pixelRatio: number; backgroundColor: string };
    expect(options).toMatchObject({ width: CARD.width, height: CARD.height, pixelRatio: 2, backgroundColor: PAPER });
    expect(names).toEqual(["scriptorian-word-web-faith-instagram.png"]);
    expect(alt).toContain("Chart: Word web, faith.");
    expect(document.querySelector(".export-paper")).toBeNull();
    click.mockRestore();
  });
});

describe("index.css", async () => {
  // Vitest stubs CSS imports, so read the file itself (Node's fs, untyped in the browser tsconfig).
  const fs = (await import(/* @vite-ignore */ "node:fs" as string)) as { readFileSync(path: string, enc: string): string };
  const css = fs.readFileSync("src/index.css", "utf8");
  it("turns dark mode off inside an exported image", () => {
    expect(css).toMatch(/@custom-variant dark\s*\{[\s\S]*?prefers-color-scheme: dark[\s\S]*?:not\(\.export-paper, \.export-paper \*\)/);
  });
  it("stacks wide-screen side-by-side layouts inside a card", () => {
    expect(css).toMatch(/\.export-card \[class\*="lg:grid-cols-"\][\s\S]*?grid-template-columns: minmax\(0, 1fr\)/);
  });
  it("gives exported images the light chart tokens", () => {
    const light = css.match(/:root,\s*\.export-paper\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
    for (const token of ["--vol-ot", "--kind-person", "--chart-surface", "--heat-strong", "--heat-none", "--heat-ink"]) expect(light).toContain(token);
  });
});

describe("verse card", () => {
  const verse = { text: "And now as I said concerning faith—faith is not to have a perfect knowledge of things.", reference: "Alma 32:21", label: "Today's verse", path: "/bofm/alma/32#v21" };

  it("prints the verse word for word with its reference and the site", () => {
    const { sheet } = verseCardSheet(verse);
    expect(sheet.textContent).toContain(verse.text);
    expect(sheet.textContent).toContain("Alma 32:21");
    expect(sheet.textContent).toContain(SITE);
    expect(sheet.textContent).toContain("Today's verse");
    expect(sheet.style.width).toBe(`${CARD.width}px`);
  });

  it("shares the words in quotation marks, with the reference and a link to the verse", () => {
    expect(verseShareText(verse)).toBe(`“${verse.text}” (Alma 32:21)\nhttps://${SITE}/bofm/alma/32#v21`);
    expect(verseAltText(verse)).toContain(verse.text);
    expect(verseFileName(verse)).toBe("scriptorian-alma-32-21.png");
  });

  it("draws a 1080 × 1350 picture and removes its copy from the page", async () => {
    const blob = await verseCardBlob(verse);
    expect(blob).not.toBeNull();
    const [node, options] = toBlob.mock.calls[0] as [HTMLElement, Record<string, unknown>];
    expect(node.textContent).toContain(verse.text);
    expect(options).toMatchObject({ width: CARD.width, height: CARD.height, pixelRatio: 2 });
    expect(document.querySelector(".export-card")).toBeNull();
  });
});
