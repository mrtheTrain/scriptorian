import { describe, expect, it } from "vitest";
import { findCitations, roman } from "./citations";

describe("roman", () => {
  it("reads Roman numerals", () => {
    expect(roman("iv")).toBe(4);
    expect(roman("xxiii")).toBe(23);
    expect(roman("cxix")).toBe(119);
  });
  it("tolerates the OCR reading l as I", () => {
    expect(roman("Ixviii")).toBe(68);
  });
  it("returns 0 for non-numerals", () => {
    expect(roman("abc")).toBe(0);
    expect(roman("")).toBe(0);
  });
});

describe("findCitations", () => {
  it("finds Webster's citations with Roman chapters and verses", () => {
    const c = findCitations("See Dan. iv. and 2 Cor. xi. 3 for this sense.");
    expect(c.map((x) => [x.book, x.chapter, x.verse])).toEqual([
      ["dan", 4, undefined],
      ["2-cor", 11, 3],
    ]);
  });
  it("ignores chapters beyond the book's length", () => {
    expect(findCitations("Dan. xc.", () => 12)).toEqual([]);
  });
  it("ignores unknown book names", () => {
    expect(findCitations("Smith, iv.")).toEqual([]);
  });
  it("gives positions that cover the citation text", () => {
    const text = "As in Gen. i.";
    const [c] = findCitations(text);
    expect(text.slice(c.start, c.end)).toBe(c.text);
  });
});

describe("findCitations with Easton's style", () => {
  it("reads chapter:verse", () => {
    const c = findCitations("named (Gen. 11:27) before his brothers; comp. 2 Sam. 11:21; 1 Kings 15:1, 7.");
    expect(c.map((x) => [x.book, x.chapter, x.verse])).toEqual([
      ["gen", 11, 27],
      ["2-sam", 11, 21],
      ["1-kgs", 15, 1],
    ]);
  });
});
