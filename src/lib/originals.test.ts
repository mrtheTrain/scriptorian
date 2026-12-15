import { describe, expect, it } from "vitest";
import { loadLexEntry, loadOriginals, originalsFor, strongLabel } from "./originals";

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
  it("has nothing outside the Bible", async () => {
    expect(await loadOriginals("bofm", "1-ne", 1, 1)).toEqual([]);
  });
});
