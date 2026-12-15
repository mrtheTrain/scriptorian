import { describe, expect, it } from "vitest";
import { loadLexEntry, loadOriginals, loadUses, originalsFor, parseStrong, searchRoots, strongLabel } from "./originals";

describe("originals", () => {
  it("has the Hebrew of Genesis 1:1 in order", async () => {
    const words = await loadOriginals("ot", "gen", 1, 1);
    expect(words.map((w) => w[3]).slice(0, 3)).toEqual(["beginning", "he created", "God"]);
    expect(strongLabel(words[2][0])).toBe("H430");
  });
  it("lines up with KJV verse numbers (Malachi 4 is Hebrew 3:19-24)", async () => {
    expect((await loadOriginals("ot", "mal", 4, 1)).length).toBeGreaterThan(5);
  });
  it("finds the Greek behind a KJV word, and its lexicon entry", async () => {
    const words = await loadOriginals("nt", "john", 3, 16);
    const [love] = originalsFor("loved", words);
    expect(love[1].normalize("NFC")).toBe("ἠγάπησεν".normalize("NFC"));
    expect((await loadLexEntry(love[0]))?.g).toMatch(/love/);
  });
  it("matches word forms and skips grammar markers", () => {
    const words: [string, string, string, string][] = [
      ["H0853", "אֵת", "'et", "<obj.>"],
      ["H0157", "אָהַב", "a.Hav", "he loves"],
    ];
    expect(originalsFor("loveth", words).map((w) => w[0])).toEqual(["H0157"]);
    expect(originalsFor("obj", words)).toEqual([]);
  });
  it("lists every verse using a root, and reads Strong's numbers from URLs", async () => {
    expect(parseStrong("h157g")).toBe("H0157G");
    expect(parseStrong("G25")).toBe("G0025");
    expect(parseStrong("love")).toBeNull();
    expect((await loadUses("H0157")).length).toBeGreaterThan(190);
    const ids = await loadUses("G0025");
    expect(ids.length).toBeGreaterThan(100);
    expect((await loadLexEntry("H0430J"))?.g).toBeTruthy(); // a sense letter the lexicon lacks still has an entry
  });
  it("finds roots by English gloss or Strong's number, most used first", async () => {
    const love = await searchRoots("love");
    expect(love.slice(0, 5).map((m) => m.hit[0])).toEqual(expect.arrayContaining(["H0157G", "G0025"]));
    expect((await searchRoots("H157")).map((m) => m.hit[0])).toContain("H0157G");
    // Gloss matches first, then the longer meaning: "mercy" finds racham (gloss "to have compassion") after eleos.
    const mercy = await searchRoots("mercy");
    const racham = mercy.findIndex((m) => m.hit[0] === "H7355");
    expect(racham).toBeGreaterThan(mercy.findIndex((m) => m.hit[0] === "G1656"));
    expect(mercy[racham].viaMeaning).toBe(true);
    expect(await searchRoots("!!")).toEqual([]);
  });
  it("has nothing outside the Bible", async () => {
    expect(await loadOriginals("bofm", "1-ne", 1, 1)).toEqual([]);
  });
});
