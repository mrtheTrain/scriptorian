import { describe, expect, it } from "vitest";
import { countWords, firstLetter, howWell, isHidden, passageAt, splitWords, STAGES, typedLetter } from "./memorize";
import { loadVerseIndex } from "./stats";
import { DAILY_VERSES } from "./daily";

const hidden = (n: number, hide: number, start = 0) => Array.from({ length: n }, (_, i) => i).filter((i) => isHidden(i, hide, start));

describe("a passage's words", () => {
  it("splits a verse without losing or changing anything", () => {
    const text = "And he said, Cæsar's: Beth-el—o'er the Lord’s house (yea, 2 or 3).";
    expect(splitWords(text).join("")).toBe(text);
    expect(splitWords(text).filter((_, i) => i % 2)).toEqual(["And", "he", "said", "Cæsar's", "Beth-el", "o'er", "the", "Lord’s", "house", "yea", "2", "or", "3"]);
    expect(countWords(text)).toBe(13);
    expect(countWords("")).toBe(0);
  });

  it("knows which key begins a word", () => {
    expect(["Faith", "Æneas", "éclat", "2"].map(firstLetter)).toEqual(["f", "a", "e", "2"]);
  });

  it("reads one letter from any kind of keyboard", () => {
    expect(typedLetter("a", "")).toBe("a");
    expect(typedLetter("n", "a")).toBe("n");
    expect(typedLetter("a", "a")).toBe("a"); // two words in a row with the same letter
    expect(typedLetter("an", "a")).toBe("n"); // a phone that sends everything so far
    expect(typedLetter("knowledge", "")).toBe("k"); // swiped or dictated
    expect(typedLetter(" knowledge", "a")).toBe("k");
    expect(typedLetter(" ", "")).toBe("");
  });

  it("fades about the share it says, spread out, and never brings a word back", () => {
    for (const start of [0, 0.37, 0.92]) {
      const [few, most] = [hidden(100, 0.25, start), hidden(100, 0.6, start)];
      expect(few.length).toBeGreaterThanOrEqual(23);
      expect(few.length).toBeLessThanOrEqual(27);
      expect(few.every((i) => most.includes(i))).toBe(true);
      expect(few.every((i, k) => !k || i - few[k - 1] > 1)).toBe(true);
    }
    expect(hidden(50, 0)).toEqual([]);
    expect(hidden(50, 1)).toHaveLength(50);
    expect(STAGES.every((s, i) => !i || s.hide >= STAGES[i - 1].hide)).toBe(true);
  });

  it("judges a typed passage kindly", () => {
    expect([howWell(0, 8), howWell(1, 8), howWell(2, 8), howWell(3, 8), howWell(4, 80), howWell(20, 80), howWell(21, 80)]).toEqual(["yes", "yes", "almost", "no", "yes", "almost", "no"]);
  });
});

describe("the passage a link names", () => {
  it("is one that exists, of a length that can be learned", async () => {
    const index = await loadVerseIndex();
    expect(passageAt("bofm.alma.32.21-23", index)).toMatchObject({ volume: "bofm", book: "alma", chapter: 32, verse: 21, end: 23 });
    for (const [v, b, c, n] of DAILY_VERSES) expect(passageAt(`${v}.${b}.${c}.${n}`, index)).not.toBeNull();
    for (const bad of ["nonsense", "", "bofm.alma.32", "bofm.alma.99.1", "bofm.alma.32.0", "bofm.alma.32.44", "bofm.alma.32.5-3", "bofm.alma.32.1-21", "ot.alma.32.21", "nt.john.3.16-99"]) {
      expect(passageAt(bad, index), bad).toBeNull();
    }
  });
});
