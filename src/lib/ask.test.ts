import { describe, expect, it } from "vitest";
import { askErrorMessage, blocks, citedItems, citeExists, NoAnswer, normalize, promptFor, segments, tidy, verifyQuotes } from "./ask";
import type { Sources } from "./askSources";
import { loadVerseIndex } from "./stats";

const NONE: Sources = { groups: [], facts: [] };
const passage = (ref: string, text: string, label = ref) => ({ ref, label, text });
const GIVEN: Sources = {
  groups: [
    { kind: "here", why: "Alma 32, which the reader has open", passages: [passage("bofm.alma.32.21", "And now as I said concerning faith"), passage("bofm.alma.32.22", "And now, behold, I say unto you")] },
    { kind: "named", why: "Named in the question", passages: [passage("nt.heb.11.1", "Now faith is the substance of things hoped for", "Hebrews 11:1")] },
  ],
  facts: [
    { kind: "word", item: "word:faith", label: "faith", text: "Webster 1828: FAITH, n. 1. Belief; the assent of the mind to the truth." },
    { kind: "root", item: "root:G4102G", label: "pistis (faith)", text: "Greek πίστις (pistis), “faith”" },
    { kind: "name", item: "name:Joseph Smith, Jun.", label: "Joseph Smith, Jun.", text: "Named in 1 verse" },
  ],
};

describe("segments", () => {
  it("splits text, citations and quotations", () => {
    const s = segments('Faith is "not to have a perfect knowledge" [bofm.alma.32.21].');
    expect(s.map((x) => Object.keys(x)[0])).toEqual(["text", "quote", "text", "cites", "text"]);
  });
  it("reads verse runs and shorthand after a full ref", () => {
    const [, c] = segments("See [bofm.alma.32.21-23, 27; nt.heb.11.1]");
    expect("cites" in c && c.cites.map((x) => `${x.book}.${x.chapter}.${x.verse}${x.end ? `-${x.end}` : ""}`)).toEqual(["alma.32.21-23", "alma.32.27", "heb.11.1"]);
  });
  it("reads a chapter and verse of the same book after a full ref", () => {
    const [c] = segments("[bofm.alma.32.37, 32.41-42, 33.23]");
    expect("cites" in c && c.cites.map((x) => `${x.book}.${x.chapter}.${x.verse}${x.end ? `-${x.end}` : ""}`)).toEqual(["alma.32.37", "alma.32.41-42", "alma.33.23"]);
  });
  it("ignores a range that runs backwards", () => {
    const [c] = segments("[bofm.alma.32.23-21]");
    expect("cites" in c && c.cites[0]).toMatchObject({ verse: 23, end: undefined });
  });
  it("reads cited words, roots and names, even those with a comma, beside verses", () => {
    expect(segments("[word:faith; root:G4102G; bofm.alma.32.21]")).toEqual([{ item: "word:faith" }, { item: "root:G4102G" }, { cites: [{ volume: "bofm", book: "alma", chapter: 32, verse: 21, end: undefined }] }]);
    expect(segments("[name:Joseph Smith, Jun.]")).toEqual([{ item: "name:Joseph Smith, Jun." }]);
  });
  it("leaves bracketed text that isn't a ref alone", () => {
    expect(segments("[see above]")).toEqual([{ text: "[see above]" }]);
  });
});

describe("blocks", () => {
  it("separates paragraphs and lists and strips markdown emphasis", () => {
    expect(blocks("The Greek *agapē*, love.\n\n* 2 * 3\n* one *two*")).toEqual([{ p: "The Greek agapē, love." }, { list: ["2 * 3", "one two"] }]);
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
    const q = await verifyQuotes('Paul calls faith "the substance of things hoped for" [nt.heb.11.1].', NONE, index);
    expect([...q.values()]).toEqual([true]);
  });
  it("flags invented quotations", async () => {
    const index = await loadVerseIndex();
    const q = await verifyQuotes('He said "faith is a tiny mustard seed of hope" [bofm.alma.32.21].', NONE, index);
    expect([...q.values()]).toEqual([false]);
  });
  it("normalizes punctuation and case", () => {
    expect(normalize("Faith, Hope—and CHARITY!")).toBe("faith hope and charity");
  });
});

describe("an answer checked against its sources", () => {
  it("keeps what it was given, by the spelling it was given, and drops what doesn't exist or wasn't", async () => {
    const index = await loadVerseIndex();
    expect(tidy("Faith [word:faith] is pistis [root:G4102], not hope [word:hope] [bofm.alma.99.1].", GIVEN, index)).toBe("Faith [word:faith] is pistis [root:G4102G], not hope.");
    expect(tidy("One [bofm.alma.32.21; bofm.alma.99.1; word:mercy] and [see above].", GIVEN, index)).toBe("One [bofm.alma.32.21] and [see above].");
  });
  it("gives a Hebrew or Greek word its own number back when a neighbor's was written", async () => {
    const index = await loadVerseIndex();
    const root = (item: string, label: string) => ({ kind: "root" as const, item, label, text: label });
    const given: Sources = { groups: [], facts: [root("root:G5287", "hupostasis (confidence/essence)"), root("root:G1650", "elegchos (rebuke)"), root("root:H0430G", "e.lo.him (God)"), root("root:H1254A", "ba.ra (to create)")] };
    expect(tidy("Substance is hupostasis ([root:G5287]) and evidence is elegchos ([root:G5287]).", given, index)).toBe("Substance is hupostasis ([root:G5287]) and evidence is elegchos ([root:G1650]).");
    // Named after its number, or somewhere before: left as written.
    expect(tidy("God is [root:H0430G] e.lo.him, a plural; created is [root:H1254A] ba.ra.", given, index)).toBe("God is [root:H0430G] e.lo.him, a plural; created is [root:H1254A] ba.ra.");
  });
  it("links a verse named in plain words, unless the line cites it already or quotes it", async () => {
    const index = await loadVerseIndex();
    expect(tidy('Yet James 2:24 adds works.\nDoctrine and Covenants 93:8 calls him the Word [dc.dc.93.8]; Webster has "Christ. John 1:1".', GIVEN, index)).toBe('Yet [nt.james.2.24] adds works.\nDoctrine and Covenants 93:8 calls him the Word [dc.dc.93.8]; Webster has "Christ. John 1:1".');
    expect(tidy("See Alma 32:21-23 and Alma 99:1.", GIVEN, index)).toBe("See [bofm.alma.32.21-23] and Alma 99:1.");
  });
  it("lists what an answer cites once each, ready for a connection", () => {
    expect(citedItems("A [bofm.alma.32.21-23] b [word:faith].\n\n- c [bofm.alma.32.22; nt.heb.11.1] d [word:faith]")).toEqual(["verse:bofm.alma.32.21-23", "word:faith", "verse:nt.heb.11.1"]);
  });
  it("checks quotations of definitions too, and lets one run on to the next verse but not into another passage", async () => {
    const index = await loadVerseIndex();
    const check = async (quote: string) => [...(await verifyQuotes(`It says "${quote}".`, GIVEN, index)).values()][0];
    expect(await check("the assent of the mind to the truth")).toBe(true);
    expect(await check("concerning faith and now, behold")).toBe(true);
    expect(await check("I say unto you now faith is the substance")).toBe(false);
  });
});

describe("promptFor", () => {
  it("gives every source its reference and says what the reader is looking at", () => {
    const p = promptFor({ kind: "chapter", volume: "bofm", book: "alma", chapter: 32, verse: 21, heading: "Alma 32" }, "What is faith?", GIVEN);
    for (const part of ["[bofm.alma.32.21]", "[word:faith] Webster 1828", "[root:G4102G] Greek", "- Hebrews: a letter that doesn't name its writer", "The reader is studying Alma 32, and asks about verse 21.", "Question: What is faith?"]) expect(p).toContain(part);
  });
});

describe("askErrorMessage", () => {
  it("explains common failures plainly", () => {
    expect(askErrorMessage(new Error("[AI/fetch-error] 404 models/x not found"))).toMatch(/model isn't available/);
    expect(askErrorMessage(new Error("429 RESOURCE_EXHAUSTED"))).toMatch(/free allowance/);
    // Gemini's free tier answers 429 when it is busy for everyone; that isn't our allowance.
    expect(askErrorMessage(new Error('[429 ] Gemini Developer API is overloaded. [{"reason":"GEMINI_DEVELOPER_OVERLOADED"}]'))).toMatch(/very busy/);
    expect(askErrorMessage(new Error("AI: Failed to parse stream (AI/parse-failed)"))).toMatch(/broke off/);
    expect(askErrorMessage(new Error("AppCheck token invalid"))).toMatch(/identity/);
    expect(askErrorMessage(new TypeError("Failed to fetch"))).toMatch(/couldn't be reached/);
    expect(askErrorMessage(new NoAnswer())).toMatch(/another way/);
    expect(askErrorMessage("weird")).toMatch(/Something went wrong/);
  });
});
