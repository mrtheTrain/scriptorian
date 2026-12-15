import { describe, expect, it } from "vitest";
import { intersect, searchWords } from "./textSearch";
import { loadVerseIndex } from "./stats";

describe("searchWords", () => {
  it("finds verses with every word", async () => {
    const index = await loadVerseIndex();
    const r = await searchWords("faith seed", index);
    expect(r.ids).toContain(index.id("bofm", "alma", 32, 36));
  });
  it("matches an exact phrase, common words included", async () => {
    const index = await loadVerseIndex();
    const r = await searchWords('"go and do the things which the Lord hath commanded"', index);
    expect(r.ids).toContain(index.id("bofm", "1-ne", 3, 7));
    expect(r.total).toBeLessThan(5);
  });
  it("explains a search it can't run", async () => {
    const index = await loadVerseIndex();
    expect((await searchWords("the and", index)).note).toMatch(/indexed/);
    expect((await searchWords("xylophone", index)).note).toMatch(/isn't in the scriptures/);
  });
  it("intersects sorted id lists", () => {
    expect(intersect([1, 3, 5, 7], [3, 4, 7])).toEqual([3, 7]);
  });
});
