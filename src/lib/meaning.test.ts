import { describe, expect, it } from "vitest";
import { topMatches } from "./meaning";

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
