import { describe, expect, it } from "vitest";
import { countWords, distinctiveWords, isContentWord, keyness, tokenize, topWords } from "./textstats";

describe("tokenize", () => {
  it("lowercases words and folds possessives", () => {
    expect(tokenize("The Lord's house, and the LORD’s word!")).toEqual(["the", "lord", "house", "and", "the", "lord", "word"]);
  });
  it("keeps inner apostrophes and skips numbers and punctuation", () => {
    expect(tokenize("I'll go—1 Nephi 3:7; ne'er")).toEqual(["i'll", "go", "nephi", "ne'er"]);
  });
  it("returns nothing for empty text", () => {
    expect(tokenize("")).toEqual([]);
  });
});

describe("isContentWord", () => {
  it("leaves out grammar words, archaic forms and narrative glue", () => {
    for (const w of ["the", "unto", "thee", "behold", "came", "a"]) expect(isContentWord(w)).toBe(false);
  });
  it("keeps meaningful words", () => {
    for (const w of ["faith", "covenant", "nephi", "seed"]) expect(isContentWord(w)).toBe(true);
  });
});

describe("keyness", () => {
  it("is positive when a word is overused in the selection and negative when underused", () => {
    expect(keyness(50, 1000, 10, 10000)).toBeGreaterThan(10.83);
    expect(keyness(1, 1000, 500, 10000)).toBeLessThan(0);
  });
  it("is zero when the rates are equal", () => {
    expect(Math.abs(keyness(10, 1000, 100, 10000))).toBeLessThan(1e-9);
  });
  it("handles a word missing from the rest", () => {
    expect(Number.isFinite(keyness(5, 100, 0, 1000))).toBe(true);
  });
});

describe("counting", () => {
  const verses = ["And faith, faith, faith.", "Hope and charity and faith."];
  it("counts every token", () => {
    const { counts, total } = countWords(verses);
    expect(total).toBe(9);
    expect(counts.get("faith")).toBe(4);
  });
  it("ranks content words by frequency", () => {
    const { counts } = countWords(verses);
    expect(topWords(counts, 2).map((w) => w.word)).toEqual(["faith", "charity"]);
  });
  it("finds words distinctive against a corpus", () => {
    const sel = countWords(["seed seed seed seed seed tree"]);
    const corpus = new Map([["seed", 6], ["tree", 500]]);
    const out = distinctiveWords(sel.counts, sel.total, corpus, 100000, 10);
    expect(out[0].word).toBe("seed");
    expect(out.some((w) => w.word === "tree")).toBe(false);
  });
});
