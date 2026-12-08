import { describe, expect, it } from "vitest";
import { mirrored, mirrorMap, stem } from "./mirror";
import { loadBook } from "./scriptures";
import { loadCorpus } from "./stats";

describe("mirrored", () => {
  it("finds the nested pairs of a palindrome", () => {
    const units = ["a", "b", "c", "b", "a"];
    expect(mirrored(units.length, (i, j) => units[i] === units[j])).toEqual([
      [0, 4],
      [1, 3],
    ]);
  });
  it("skips units that break the nesting", () => {
    const units = ["a", "x", "b", "a", "b"];
    expect(mirrored(units.length, (i, j) => units[i] === units[j])).toHaveLength(1);
  });
  it("handles empty and single units", () => {
    expect(mirrored(0, () => true)).toEqual([]);
    expect(mirrored(1, () => true)).toEqual([]);
  });
});

describe("stem", () => {
  it("folds simple endings", () => {
    expect(stem("branches")).toBe("branche");
    expect(stem("believeth")).toBe("believ");
    expect(stem("s")).toBe("s");
  });
});

describe("mirror map", () => {
  it("finds the mirror of Alma 36 (v1 ↔ v30, at least eight levels)", async () => {
    const [book, corpus] = await Promise.all([loadBook("bofm", "alma"), loadCorpus()]);
    const map = mirrorMap(book.chapters[35].verses, corpus.counts);
    expect(map.pairs.length).toBeGreaterThanOrEqual(8);
    expect(map.pairs[0]).toEqual([0, 29]);
    expect(map.shared(0, 29)).toContain("prosper");
  });
  it("never pairs neighbors and stays nested", async () => {
    const [book, corpus] = await Promise.all([loadBook("nt", "matt"), loadCorpus()]);
    const map = mirrorMap(book.chapters[6].verses, corpus.counts);
    for (let k = 0; k < map.pairs.length; k++) {
      const [i, j] = map.pairs[k];
      expect(j - i).toBeGreaterThanOrEqual(2);
      if (k > 0) {
        expect(i).toBeGreaterThan(map.pairs[k - 1][0]);
        expect(j).toBeLessThan(map.pairs[k - 1][1]);
      }
    }
  });
  it("copes with a chapter of one or two verses", () => {
    expect(mirrorMap(["Only one verse."], {}).pairs).toEqual([]);
    expect(mirrorMap([], {}).n).toBe(0);
  });
});
