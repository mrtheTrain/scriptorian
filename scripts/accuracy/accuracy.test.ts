import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript, no types
import { errorRate, keyOf, locate, pick, rng, share, tokens, wordErrors, wordIndex } from "./lib.mjs";

const t = (s: string) => tokens(s) as string[];

describe("dictionary accuracy scoring", () => {
  it("draws the same sample for the same seed, without repeats", () => {
    const a = pick(1000, 50, rng(7));
    expect(a).toEqual(pick(1000, 50, rng(7)));
    expect(a).not.toEqual(pick(1000, 50, rng(8)));
    expect(new Set(a).size).toBe(50);
  });

  it("counts wrong, missing and extra words, not punctuation, case or accents", () => {
    expect(wordErrors(t("The act of viewing."), t("the act, of viewing"))).toBe(0);
    expect(wordErrors(t("Fr. gré; heav'n"), t("Fr. gre; heavn"))).toBe(0);
    expect(wordErrors(t("to give or afford what is wanted"), t("to give or afforc what wanted now"))).toBe(3);
    expect(wordErrors(t("a species of sandpiper"), t("aspecies of sandpiper"))).toBe(2);
    expect(wordErrors([], t("two words"))).toBe(2);
  });

  it("finds a passage inside a longer entry without charging for its surroundings", () => {
    expect(wordErrors(t("free unmerited love"), t("favor the free unmerited love of God"), true)).toBe(0);
    expect(wordErrors(t("free unmerited love"), t("favor the free unmeritod love of God"), true)).toBe(1);
    expect(wordErrors(t("free unmerited love"), [], true)).toBe(3);
  });

  it("pools errors over words and keeps the rate inside its interval", () => {
    const r = errorRate([{ errors: 1, words: 10 }, { errors: 0, words: 90 }, { errors: 2, words: 100 }]);
    expect(r).toMatchObject({ errors: 3, words: 200, rate: 0.015 });
    expect(r.low).toBeLessThanOrEqual(r.rate);
    expect(r.high).toBeGreaterThanOrEqual(r.rate);
    expect(errorRate([])).toMatchObject({ rate: 0, words: 0 });
  });

  it("doesn't claim certainty from a perfect score", () => {
    expect(share(0, 100).high).toBeGreaterThan(0.03);
    expect(share(0, 100).low).toBe(0);
  });

  it("makes keys as the dictionary does", () => {
    expect(keyOf("ÆGIS")).toBe("aegis");
    expect(keyOf("SWEET'-HEART")).toBe("sweet-heart");
    expect(keyOf("ABDOMINAL RING")).toBe("abdominal-ring");
  });

  it("finds a misread passage on the scan by its neighbors", () => {
    const filler = Array.from({ length: 300 }, (_, i) => `w${i}`);
    const scan = [...filler, ...t("a fowl a species of sandpiper with long legs"), ...filler.map((w) => `${w}x`)];
    const context = [...filler.slice(-10), ...t("a fowl aspecies of sandpiper with long legs")];
    const hit = locate(wordIndex(scan), context, 10, context.length);
    expect(hit.positions).toContain(scan.indexOf("sandpiper"));
    // Only our own lines, not the same common words next door.
    const near = [...filler, ...t("the end of the first entry"), ...t("the state of the art"), ...t("of the next entry the last"), ...filler.map((w) => `${w}x`)];
    const all = near.slice(280, 330), at = near.indexOf("state") - 1;
    expect(locate(wordIndex(near), all, at - 280, at - 275).positions).toEqual([0, 1, 2, 3, 4].map((k) => at + k));
    expect(locate(wordIndex(scan), ["nothing", "here"], 0, 2)).toBeNull();
  });
});
