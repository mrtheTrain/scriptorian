import { describe, expect, it } from "vitest";
import { loadVectors, topMatches } from "./meaning";
import { formatRef, loadSimilar, loadVerseIndex } from "./stats";

describe("topMatches", () => {
  const meta = { model: "m", dims: 2, count: 4, scale: 1 / 127 };
  const vectors = new Int8Array([127, 0, 0, 127, 90, 90, -127, 0]);
  it("ranks verses by closeness to the question", () => {
    const hits = topMatches(new Float32Array([1, 0]), vectors, meta, 3);
    expect(hits.map((h) => h.id)).toEqual([0, 2, 1]);
    expect(hits[0].score).toBeCloseTo(1);
  });
  it("searches only the verses kept", () => {
    expect(topMatches(new Float32Array([1, 0]), vectors, meta, 2, (id) => id > 0).map((h) => h.id)).toEqual([2, 1]);
  });
});

describe("similar verses (scripts/build-similar.mjs)", () => {
  it("has 15 other verses for every verse", async () => {
    const index = await loadVerseIndex();
    const { layout } = index;
    const total = layout.books.reduce((n, b) => n + b.c.reduce((a, c) => a + c, 0), 0);
    for (const [i, b] of layout.books.entries()) {
      const similar = await loadSimilar(b.v, b.b);
      expect(similar.map((c) => c.length), b.t).toEqual(b.c);
      let id = index.bookStart(i);
      for (const ids of similar.flat()) {
        if (ids.length !== 15 || new Set(ids).size !== 15 || ids.includes(id) || ids.some((x) => !(x >= 0 && x < total))) throw new Error(`${b.t}: verse id ${id} has ${ids}`);
        id++;
      }
    }
  });

  it("matches the vectors search uses, so rebuild both together", async () => {
    const [{ meta, vectors }, index] = await Promise.all([loadVectors(), loadVerseIndex()]);
    for (const [v, b, c, n] of [["nt", "john", 3, 16], ["bofm", "alma", 32, 21], ["dc", "dc", 76, 22], ["pgp", "moses", 1, 39], ["ot", "ps", 23, 1]] as const) {
      const id = index.id(v, b, c, n);
      const own = Float32Array.from(vectors.subarray(id * meta.dims, (id + 1) * meta.dims), (x) => x * meta.scale);
      const want = topMatches(own, vectors, meta, 15, (other) => other !== id).map((h) => h.id);
      expect(new Set((await loadSimilar(v, b))[c - 1][n - 1]), `${b} ${c}:${n}`).toEqual(new Set(want));
    }
  });

  it("puts Doctrine and Covenants 49:5 closest to John 3:16", async () => {
    const index = await loadVerseIndex();
    expect(formatRef(index.ref((await loadSimilar("nt", "john"))[2][15][0]))).toBe("Doctrine and Covenants 49:5");
  });
});
