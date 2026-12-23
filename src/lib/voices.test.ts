import { describe, expect, it } from "vitest";
import { loadBook } from "./scriptures";
import { VOICES, voiceOf, voicesOf } from "./voices";

describe("who wrote a book or speaks in it", () => {
  it.each(VOICES.flatMap((v) => v.from.map(([ref, word]) => [ref, word, v.says])))("%s has “%s” (%s)", async (ref, word) => {
    const [volume, book, c, v] = ref.split(".");
    expect((await loadBook(volume, book)).chapters[Number(c) - 1].verses[Number(v) - 1]).toMatch(new RegExp(word, "i"));
  });
  it("tells a chapter's speaker from the book's, and says nothing where the book doesn't", () => {
    const p = (ref: string, label: string) => ({ ref, label, text: "" });
    expect(voicesOf([p("bofm.alma.26.21", "Alma 26:21"), p("bofm.ether.12.28", "Ether 12:28"), p("nt.1-cor.13.4", "1 Corinthians 13:4"), p("nt.col.3.14", "Colossians 3:14"), p("ot.job.1.1", "Job 1:1")])).toEqual([
      "Alma 26: the words of Ammon to his brethren",
      "Ether: written by Moroni from the record of the Jaredites; in chapter 12 he tells of the Lord speaking with him",
      "1 Corinthians, Colossians: a letter of Paul",
    ]);
    expect(voiceOf(p("bofm.moro.7.47", "Moroni 7:47"))?.by).toBe("Mormon");
    expect(voiceOf(p("bofm.ether.12.34", "Ether 12:34"))?.by).toBe("Moroni");
    expect(voiceOf(p("bofm.alma.5.14", "Alma 5:14"))?.by).toBeUndefined();
  });
});
