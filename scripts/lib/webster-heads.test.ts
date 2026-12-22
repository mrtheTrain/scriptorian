import { describe, expect, it } from "vitest";
import { barredEnding, betterReading, damagedHead, isSure, makeLexicon, makeSpelling, orderedHeads, plainHead, readingCost, resolveHead, strandedRuns } from "./webster-heads.mjs";

const lexicon = makeLexicon(
  new Map([
    ["climate", 0], ["climax", 0], ["climb", 0], ["trust", 0], ["trusty", 0], ["truth", 0], ["troth", 0], ["try", 0],
    ["contest", 0], ["technical", 0], ["technically", 0], ["technicality", 1], ["technics", 0], ["breasthqok", 1],
  ]),
);

describe("damaged headwords", () => {
  it("sees a headword before a part of speech, however damaged", () => {
    expect(damagedHead("€LU MAX, n. [Gr.] In rhetoric")?.token).toBe("€LU MAX");
    expect(damagedHead("ASP'EN or ASP, n. [D. esp.]")).toMatchObject({ token: "ASP'EN", also: "ASP" });
  });

  it("leaves running text and authorities alone", () => {
    expect(damagedHead("the seventh letter, a. consonant")).toBeNull();
    expect(damagedHead("Shak. n.")).toBeNull();
  });

  it("reads the barred C", () => {
    expect(plainHead("ACOUS'TI€")).toBe("acoustic");
    expect(plainHead("LOXODROM'Té")).toBe("loxodromic");
    expect(plainHead("O€€A'SION")).toBe("occasion");
    expect(barredEnding("athletle")).toBe("athletic");
    expect(barredEnding("hydraulleal")).toBe("hydraulical");
    expect(barredEnding("whistle")).not.toBe("whistle"); // so it is used only when the result is a word and the key is not
  });

  it("charges look-alike letters less than other changes", () => {
    expect(readingCost("troth", "truth")).toBeLessThan(readingCost("trzth", "truth"));
    expect(readingCost("climax", "climax")).toBe(0);
  });

  it("accepts only a word that belongs between the neighbors", () => {
    expect(resolveHead("€LU MAX", "climate", "climb", lexicon, "n.")).toBe("climax");
    expect(resolveHead("TROTH", "trusty", "try", lexicon, "n.")).toBe("truth");
    expect(resolveHead("€LU MAX", "trust", "try", lexicon, "n.")).not.toBe("climax");
  });

  it("does not turn a noun into its adverb", () => {
    expect(resolveHead("TECHNICAL'ITY", "technical", "technics", lexicon, "n.")).toBe("technicality");
  });

  it("knows which words it is sure of", () => {
    expect(isSure("climax", lexicon)).toBe(true);
    expect(isSure("breasthqok", lexicon)).toBe(false);
  });

  it("keeps a run of clean headwords that nothing else places", () => {
    const run = strandedRuns([
      { line: 1, token: "PHAR'ISAISM", pos: "n." },
      { line: 5, token: "PHARMACEU'TICS", pos: "n." },
      { line: 400, token: "ZEAL", pos: "n." },
    ]);
    expect(run.map((r: { key: string }) => r.key)).toEqual(["pharisaism", "pharmaceutics"]);
  });
});

describe("choosing between two readings", () => {
  const page = (...heads: string[]) => heads.map((h) => `${h}, n. A word.`).join("\n");

  it("counts the headwords in order", () => {
    expect(orderedHeads(page("ABLE", "ACRE", "ZEAL", "ADAGE"))).toBe(3);
  });

  it("prefers the page that keeps its entries apart when the text is about as good", () => {
    const spliced = { source: "archive", bad: 0.041, text: page("SUBORN", "SUBTLE") };
    const clean = { source: "ours", bad: 0.0413, text: page("SUBORN", "SUBPENA", "SUBTILE", "SUBTLE") };
    expect(betterReading(spliced, clean).source).toBe("ours");
    expect(betterReading(spliced, { ...clean, bad: 0.09 }).source).toBe("archive");
  });

  it("scores a likely spelling above a garbled one", () => {
    const spelling = makeSpelling(["caution", "cautious", "cautiousness", "righteousness", "outlaw"]);
    expect(spelling("cautiousness")).toBeGreaterThan(spelling("cautlousness"));
  });
});
