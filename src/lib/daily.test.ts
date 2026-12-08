import { describe, expect, it } from "vitest";
import { DAILY_VERSES, todaysVerse } from "./daily";
import { loadBook } from "./scriptures";

describe("today's verse", () => {
  it("every reference resolves to real verse text", async () => {
    for (const [volume, book, chapter, verse] of DAILY_VERSES) {
      const b = await loadBook(volume, book);
      const text = b.chapters[chapter - 1]?.verses[verse - 1];
      expect(text, `${volume}/${book} ${chapter}:${verse}`).toBeTruthy();
    }
  });
  it("is the same all day and changes the next day", () => {
    const morning = new Date(2026, 11, 7, 6, 0), night = new Date(2026, 11, 7, 23, 0), next = new Date(2026, 11, 8, 6, 0);
    expect(todaysVerse(morning)).toEqual(todaysVerse(night));
    expect(todaysVerse(next)).not.toEqual(todaysVerse(morning));
  });
  it("has no repeated references", () => {
    const keys = DAILY_VERSES.map((r) => r.join("/"));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
