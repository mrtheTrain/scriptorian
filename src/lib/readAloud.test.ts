import { describe, expect, it } from "vitest";
import { splitVerse, wordAt } from "./readAloud";

describe("wordAt", () => {
  const text = "And it came to pass, that I, Nephi, said unto my father";
  it("finds the word a speech boundary points to", () => {
    const parts = splitVerse(text);
    expect(parts[wordAt(text, 0)!]).toBe("And");
    expect(parts[wordAt(text, text.indexOf("Nephi"))!]).toBe("Nephi");
    expect(parts[wordAt(text, text.indexOf("father"))!]).toBe("father");
  });
  it("keeps the word before when pointing at punctuation", () => {
    const parts = splitVerse(text);
    expect(parts[wordAt(text, text.indexOf(","))!]).toBe("pass");
  });
  it("has no word before the text starts", () => {
    expect(wordAt(text, -5)).toBeUndefined();
  });
});
