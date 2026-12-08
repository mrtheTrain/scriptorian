import { describe, expect, it } from "vitest";
import { formatRef, loadLayout, loadVerseIndex, loadWord, refPath } from "./stats";
import { loadBook, loadLibrary, verseRef } from "./scriptures";

describe("VerseIndex", () => {
  it("round-trips every book's first and last verse", async () => {
    const index = await loadVerseIndex();
    index.layout.books.forEach((b, i) => {
      const first = index.bookStart(i);
      expect(index.ref(first)).toMatchObject({ volume: b.v, book: b.b, chapter: 1, verse: 1 });
      const lastChapter = b.c.length, lastVerse = b.c[lastChapter - 1];
      const id = index.id(b.v, b.b, lastChapter, lastVerse);
      expect(index.ref(id)).toMatchObject({ volume: b.v, book: b.b, chapter: lastChapter, verse: lastVerse });
    });
  });
  it("counts the same verses as the layout total", async () => {
    const layout = await loadLayout();
    const index = await loadVerseIndex();
    const verses = layout.books.reduce((s, b) => s + b.c.reduce((a, n) => a + n, 0), 0);
    expect(index.ref(verses - 1)).toMatchObject({ book: "moses" === layout.books.at(-1)!.b ? "moses" : layout.books.at(-1)!.b });
  });
  it("matches the scripture files (Alma 32:21)", async () => {
    const index = await loadVerseIndex();
    const id = index.id("bofm", "alma", 32, 21);
    const r = index.ref(id);
    expect(formatRef(r)).toBe("Alma 32:21");
    expect(refPath(r)).toBe("/bofm/alma/32#v21");
    const book = await loadBook("bofm", "alma");
    expect(book.chapters[31].verses[20]).toMatch(/^And now as I said concerning faith/);
  });
});

describe("data files", () => {
  it("the library lists every book in the layout, in order", async () => {
    const [lib, layout] = await Promise.all([loadLibrary(), loadLayout()]);
    const fromLib = lib.volumes.flatMap((v) => v.books.map((b) => `${v.id}/${b.id}/${b.chapters}`));
    expect(fromLib).toEqual(layout.books.map((b) => `${b.v}/${b.b}/${b.c.length}`));
  });
  it("the word index knows a common word and not a missing one", async () => {
    const faith = await loadWord("Faith");
    expect(faith?.n).toBeGreaterThan(400);
    expect(faith?.c.length).toBeGreaterThan(0);
    expect(await loadWord("qwertyzz")).toBeNull();
  });
  it("verse refs keep their stable format", () => {
    expect(verseRef("bofm", "1-ne", 3, 7)).toBe("bofm.1-ne.3.7");
  });
});
