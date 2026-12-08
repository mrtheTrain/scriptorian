import { describe, expect, it } from "vitest";
import { askErrorMessage, blocks, citeExists, gatherPassages, normalize, segments, verifyQuotes } from "./ask";
import { loadVerseIndex } from "./stats";

describe("segments", () => {
  it("splits text, citations and quotations", () => {
    const s = segments('Faith is "not to have a perfect knowledge" [bofm.alma.32.21].');
    expect(s.map((x) => Object.keys(x)[0])).toEqual(["text", "quote", "text", "cites", "text"]);
  });
  it("reads verse runs and shorthand after a full ref", () => {
    const [, c] = segments("See [bofm.alma.32.21-23, 27; nt.heb.11.1]");
    expect("cites" in c && c.cites.map((x) => `${x.book}.${x.chapter}.${x.verse}${x.end ? `-${x.end}` : ""}`)).toEqual(["alma.32.21-23", "alma.32.27", "heb.11.1"]);
  });
  it("ignores a range that runs backwards", () => {
    const [c] = segments("[bofm.alma.32.23-21]");
    expect("cites" in c && c.cites[0]).toMatchObject({ verse: 23, end: undefined });
  });
  it("leaves bracketed text that isn't a ref alone", () => {
    expect(segments("[see above]")).toEqual([{ text: "[see above]" }]);
  });
});

describe("blocks", () => {
  it("separates paragraphs and lists and strips markdown emphasis", () => {
    expect(blocks("**Faith** is hope.\n\n- one\n- two\nAfter.")).toEqual([{ p: "Faith is hope." }, { list: ["one", "two"] }, { p: "After." }]);
  });
});

describe("citeExists", () => {
  it("accepts real verses and rejects missing ones", async () => {
    const index = await loadVerseIndex();
    expect(citeExists(index, { volume: "bofm", book: "alma", chapter: 32, verse: 21 })).toBe(true);
    expect(citeExists(index, { volume: "bofm", book: "alma", chapter: 99, verse: 1 })).toBe(false);
    expect(citeExists(index, { volume: "bofm", book: "alma", chapter: 32, verse: 40, end: 90 })).toBe(false);
    expect(citeExists(index, { volume: "xx", book: "yy", chapter: 1, verse: 1 })).toBe(false);
  });
});

describe("verifyQuotes", () => {
  it("accepts word-for-word quotations, including from a cited verse outside the passages", async () => {
    const index = await loadVerseIndex();
    const q = await verifyQuotes('Paul calls faith "the substance of things hoped for" [nt.heb.11.1].', [], index);
    expect([...q.values()]).toEqual([true]);
  });
  it("flags invented quotations", async () => {
    const index = await loadVerseIndex();
    const q = await verifyQuotes('He said "faith is a tiny mustard seed of hope" [bofm.alma.32.21].', [], index);
    expect([...q.values()]).toEqual([false]);
  });
  it("normalizes punctuation and case", () => {
    expect(normalize("Faith, Hope—and CHARITY!")).toBe("faith hope and charity");
  });
});

describe("gatherPassages", () => {
  it("includes the whole chapter, the verse's related verses and verses for rare words", async () => {
    const p = await gatherPassages({ volume: "bofm", book: "alma", chapter: 32, verse: 21, heading: "Alma 32" }, "What is the seed?");
    expect(p.filter((x) => x.ref.startsWith("bofm.alma.32.")).length).toBe(43);
    expect(p.length).toBeGreaterThan(43);
    expect(new Set(p.map((x) => x.ref)).size).toBe(p.length);
  });
  it("never includes anything but scripture text", async () => {
    const p = await gatherPassages({ volume: "nt", book: "john", chapter: 3, heading: "John 3" }, "What does born again mean?");
    for (const x of p) expect(x.ref).toMatch(/^[a-z]+\.[a-z0-9-]+\.\d+\.\d+$/);
  });
});

describe("askErrorMessage", () => {
  it("explains common failures plainly", () => {
    expect(askErrorMessage(new Error("[AI/fetch-error] 404 models/x not found"))).toMatch(/model isn't available/);
    expect(askErrorMessage(new Error("429 RESOURCE_EXHAUSTED"))).toMatch(/free allowance/);
    // Gemini's free tier answers 429 when it is busy for everyone; that isn't our allowance.
    expect(askErrorMessage(new Error('[429 ] Gemini Developer API is overloaded. [{"reason":"GEMINI_DEVELOPER_OVERLOADED"}]'))).toMatch(/very busy/);
    expect(askErrorMessage(new Error("AppCheck token invalid"))).toMatch(/identity/);
    expect(askErrorMessage(new TypeError("Failed to fetch"))).toMatch(/couldn't be reached/);
    expect(askErrorMessage("weird")).toMatch(/Something went wrong/);
  });
});
