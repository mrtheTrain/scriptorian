/** "In this chapter": facts the per-chapter data (public/chapters/) must keep, however the matching is tuned. */
import { readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { chapterCounts, loadChapterInsights, type ChapterInsights } from "../../src/lib/chapterInsights";
import { formatRange, loadVerseIndex, type VerseIndex } from "../../src/lib/stats";
import { printed, senseText } from "./chapters.mjs";

let index: VerseIndex;
const all = new Map<string, ChapterInsights[]>();
const texts = new Map<string, string[][]>();
const at = (path: string) => {
  const [v, b, c] = path.split("/");
  return all.get(`${v}/${b}`)![Number(c) - 1];
};

beforeAll(async () => {
  index = await loadVerseIndex();
  for (const { v, b } of index.layout.books) {
    all.set(`${v}/${b}`, await loadChapterInsights(v, b));
    const book = JSON.parse(await readFile(`public/scriptures/${v}/${b}.json`, "utf8"));
    texts.set(`${v}/${b}`, book.chapters.map((c: { verses: string[] }) => c.verses));
  }
});

describe("chapter insights", () => {
  it("has an entry for every chapter, and every verse it names is in the chapter", () => {
    for (const { v, b, c } of index.layout.books) {
      const chapters = all.get(`${v}/${b}`)!;
      expect(chapters.length).toBe(c.length);
      chapters.forEach((ch, i) => {
        const verses = [
          ...(ch.questions ?? []).map((q) => q[0]),
          ...(ch.shared ?? []).flatMap((s) => [s[0], s[1]]),
          ...(ch.mirrors ?? []).map((m) => m[0] + m[1] - 1),
          ...(ch.webster ?? []).flatMap((w) => w[3]),
        ];
        for (const n of verses) if (n < 1 || n > c[i]) throw new Error(`${b} ${i + 1}:${n}`);
      });
    }
  });

  it("prints every shared passage as the chapter has it", () => {
    for (const [book, chapters] of all)
      chapters.forEach((ch, i) => {
        for (const [from, to, opening] of ch.shared ?? []) expect(texts.get(book)![i].slice(from - 1, to).join(" ")).toContain(opening);
      });
  });

  it("finds a long quotation from both sides, chapter by chapter", () => {
    const where = (path: string) => at(path).shared!.flatMap((s) => s[3].map(([a, b]) => formatRange(index, a, b)));
    expect(where("ot/isa/53")).toContain("Mosiah 14:1–12");
    expect(where("bofm/mosiah/14")).toContain("Isaiah 53:1–12");
    expect(where("bofm/2-ne/16")).toContain("Isaiah 6:1–13");
    expect(where("ot/isa/6")).toContain("2 Nephi 16:1–13");
  });

  it("keeps different words of one verse apart", () => {
    const rows = at("bofm/alma/36").shared!.filter((s) => s[0] === 2);
    const places = (words: RegExp) => rows.filter((r) => words.test(r[2])).flatMap((r) => r[3].map(([a, b]) => formatRange(index, a, b)));
    expect(places(/God of Abraham/)).toContain("Matthew 22:32");
    expect(places(/God of Abraham/)).not.toContain("Mosiah 24:21");
    expect(places(/bondage/)).toEqual(["Mosiah 24:21"]);
  });

  it("matches Webster's citations to the verse he had in mind", () => {
    const word = (path: string, key: string) => at(path).webster?.find((w) => w[0] === key);
    expect(word("nt/heb/11", "pilgrim")).toMatchObject({ 2: expect.stringMatching(/temporary residence on earth/), 3: [13], 4: "pilgrims" });
    expect(word("ot/1-sam/17", "carriage")).toMatchObject({ 2: expect.stringMatching(/^That which is carried/), 3: [22] });
    expect(word("ot/ps/59", "prevent")).toMatchObject({ 2: expect.stringMatching(/^To go before/), 3: [10] });
    expect(word("nt/philip/1", "conversation")).toMatchObject({ 2: expect.stringMatching(/manners; behavior/), 3: [27] });
  });

  it("gives the sense he cites the chapter for, not the one before it", () => {
    const sense = (path: string, key: string) => at(path).webster!.find((w) => w[0] === key)![2];
    expect(sense("ot/josh/20", "refuge")).toMatch(/^Cities of refuge/);
    expect(sense("nt/matt/5", "poor")).toMatch(/^Poor in spirit/);
    expect(sense("nt/rom/10", "rich")).toMatch(/^Rich in mercy/);
    expect(sense("ot/hosea/11", "cord")).toMatch(/^The cords of a man are/);
    expect(sense("ot/prov/27", "look")).toMatch(/^To look to, or unto, to watch/);
  });

  it("only shows a definition where the chapter really has the word", () => {
    let n = 0;
    for (const [book, chapters] of all)
      chapters.forEach((ch, i) => {
        for (const [key, , sense, verses, surface] of ch.webster ?? []) {
          n++;
          expect(book).toMatch(/^(ot|nt)\//);
          expect(sense).toMatch(/[a-z]{3}/);
          for (const v of verses.slice(0, 1)) expect(texts.get(book)![i][v - 1].toLowerCase()).toContain((surface ?? key).replace("'", "’").split("’")[0]);
        }
      });
    expect(n).toBeGreaterThan(3300);
  });

  it("says what's here in a few words", () => {
    expect(chapterCounts(at("bofm/alma/36"))).toBe("10 names, 3 shared passages");
    expect(chapterCounts({ questions: [[1, "Who?"]], webster: [["jot", "n.", "A tittle.", [18]]] })).toBe("1 question, 1 word Webster defines from it");
    expect(chapterCounts({})).toBe("");
    expect(chapterCounts(undefined)).toBe("");
  });
});

describe("printed", () => {
  it("gives a run back its capitals and punctuation", () => {
    expect(printed("the lord's house shall be established", "that the mountain of the LORD’s house shall be established in the top")).toBe("the LORD’s house shall be established");
    expect(printed("the lord house shall be", "of the LORD’s house shall be established")).toBe("the LORD’s house shall be");
  });
  it("stops where the two books part", () => {
    expect(printed("reigned over israel in samaria the seventeenth year", "he reigned over Israel in Samaria the eighteenth year")).toBe("reigned over Israel in Samaria the");
  });
});

describe("senseText", () => {
  it("goes back to the sense a quotation illustrates, past the etymology", () => {
    const p = ["s as z. [Fr. from L. invisibilis.]", "That can not be seen.", "He endured, as seeing him who is invisible. Heb. xi.", "2. Hidden."];
    expect(senseText(p, 2, "invisible")).toBe("That can not be seen.");
    expect(senseText(p, 3, "invisible")).toBe("Hidden.");
  });
});
