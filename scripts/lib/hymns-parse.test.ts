import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { canonicalMeter, finishStanzas, isAuthorLine, joinLines, meterLines, scrub, sentenceCase, splitLds, toStanzas } from "./hymns-parse.mjs";
import { applySuggestions, makeVoter, suggest } from "./hymns-vote.mjs";

const known = (w: string) => w !== "kternal" && (["returning", "the", "visions", "and", "blessings", "of", "old", "are", "supply", "in", "eternal", "lord", "my", "redeemer"].includes(w) || w.length > 3);

describe("hymn lines", () => {
  it("moves a bracketed turnover to the line it finishes and rejoins the broken word", () => {
    expect(joinLines(["The latter-day glory begins to come", "forth; [ turning,", "The visions and blessings of old are re-", "And angels"], known)).toEqual([
      "The latter-day glory begins to come forth;",
      "The visions and blessings of old are returning,",
      "And angels",
    ]);
  });

  it("finds a turnover whose bracket was lost", () => {
    expect(joinLines(["When through fiery trials thy pathway shall lie ply.", "My grace, all sufficient, shall be thy sup-", "The flame shall not hurt thee"], known)).toEqual([
      "When through fiery trials thy pathway shall lie",
      "My grace, all sufficient, shall be thy supply.",
      "The flame shall not hurt thee",
    ]);
  });

  it("joins a last word set alone below its line", () => {
    expect(joinLines(["How firm a foundation, ye Saints of the", "Lord,", "Is laid for your faith"], known)).toEqual(["How firm a foundation, ye Saints of the Lord,", "Is laid for your faith"]);
  });
});

describe("OCR specks", () => {
  const junk = new Set(["eta", "ol", "ee", "oa", "hs", "te", "sansa", "el", "apa", "ing"]);
  const known = (w: string) => !junk.has(w);
  it("drops specks after a line's last word and a misread stanza number before its first", () => {
    expect(scrub("The glory, bursting from afar, eta", known).line).toBe("The glory, bursting from afar,");
    expect(scrub("And hides our life above. ol ee", known).line).toBe("And hides our life above.");
    expect(scrub("oO We all partake the joy of one,", known)).toEqual({ line: "We all partake the joy of one,", fresh: true });
    expect(scrub("4 - The hungry bird resigns its prey,", known).line).toBe("The hungry bird resigns its prey,");
    expect(scrub("sansa el apa", known).line).toBe("");
  });
  it("keeps words, a garbled author and what is left of a drop initial", () => {
    expect(scrub("O Lord, do Thou", known).line).toBe("O Lord, do Thou");
    expect(scrub("Pak. Peett", known).line).toBe("Pak. Peett");
    expect(scrub('111" AN of sorrows," what a name', known).line).toBe('111" AN of sorrows," what a name');
    expect(scrub("G RACE! 'tis a charming sound,", known).line).toBe("G RACE! 'tis a charming sound,");
  });
  it("keeps the start of a line that finishes a broken word", () => {
    expect(joinLines(["At the blessed hour of prayer, trust-", "ing Him, we believe"], known)).toEqual(["At the blessed hour of prayer, trusting Him, we believe"]);
  });
});

describe("stanzas", () => {
  it("reads meters and their stanza lengths", () => {
    expect(canonicalMeter("LM.")).toBe("L.M.");
    expect(canonicalMeter("0.M.D.")).toBe("C.M.D.");
    expect(meterLines("C.M.D.")).toBe(8);
    expect(meterLines("8's & 7's.")).toBe(4);
    expect(meterLines("6 8's.")).toBe(6);
    expect(meterLines("11's.")).toBe(4);
    expect(meterLines("P.M.")).toBeNull();
  });

  it("splits stanzas whose numbers the OCR lost by the meter, and finds the author", () => {
    const lines = ["Ere long the veil will rend in twain,", "The King descend with all His train;", "The earth shall shake with awful fright,", "And all creation feel His might.", "The angel’s trumpet long shall sound,", "And wake the nations under ground;", "Throughout the vast domain of space", "’T will echo back from place to place.", "W. W. Phelps."];
    const { stanzas, author } = toStanzas(lines, "lds", known);
    expect(author).toBe("W. W. Phelps");
    const st = finishStanzas(stanzas, "L.M.", known);
    expect(st.map((s) => s.l.length)).toEqual([4, 4]);
  });

  it("separates a refrain printed after the first verse when later verses cue it", () => {
    const lines = ["1 A one", "A two", "A three", "A four", "Refrain one", "Refrain two", "2 B one", "B two", "B three", "B four", "We'll sing, etc."];
    const st = finishStanzas(toStanzas(lines, "lds").stanzas, "11's.", known);
    expect(st[1]).toEqual({ cho: true, l: ["Refrain one", "Refrain two"] });
    expect(st[2].n).toBe(2);
  });

  it("knows author lines from lines of verse", () => {
    expect(isAuthorLine("Parley P. Pratt.")).toBe(true);
    expect(isAuthorLine("Stewart's Collection.")).toBe(true);
    expect(isAuthorLine("And all creation feel His might.")).toBe(false);
  });

  it("puts a gospel hymn's capitalized first words back in sentence case", () => {
    const isName = (w: string) => w === "jesus";
    expect(sentenceCase("I NEED Thee every hour,", isName)).toBe("I need Thee every hour,");
    expect(sentenceCase("1HAVE a Saviour", isName)).toBe("I have a Saviour");
    expect(sentenceCase("JESUS, keep me near", isName)).toBe("Jesus, keep me near");
  });
});

describe("votes", () => {
  it("replaces a misread word with the word other copies have in its place", () => {
    const text = "And in the new Jerusalem\nKternal happiness for all the Saints of God";
    const voter = makeVoter("words before And in the new Jerusalem Eternal happiness for all the Saints of God and after");
    expect(applySuggestions(text, suggest(text, [voter], known))).toBe("And in the new Jerusalem\nEternal happiness for all the Saints of God");
  });

  it("never changes a word it already knows", () => {
    const text = "the Lord is my shepherd and my redeemer always";
    const voter = makeVoter("the Lord is my shepherd and my redeemed always");
    expect(suggest(text, [voter], known)).toEqual([]);
  });
});

// On the real scan, when it has been downloaded (npm run hymns:fetch).
const SCAN = "data/raw/hymns/sacredhymnsspiri00chur_10.txt";
describe.skipIf(!existsSync(SCAN))("the 1912 hymnal scan", () => {
  it("finds nearly every hymn heading", () => {
    const hymns = splitLds(readFileSync(SCAN, "utf8"));
    expect(hymns.length).toBeGreaterThanOrEqual(380);
    expect(hymns.at(-1)!.n).toBe(385);
  });
});
