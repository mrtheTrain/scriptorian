/**
 * The summaries checker: the real summaries pass, and each kind of mistake it guards against
 * (seen in the drafts: names from other chapters, invented words, skipped verses) is caught.
 */
import { mkdtemp, cp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { checkVolume, namesIn, quotesIn } from "./summaries-check.mjs";

describe("namesIn / quotesIn", () => {
  it("skips the first word of each sentence or clause", () => {
    expect(namesIn("Seeing this, Nephi prays; Laman and Lemuel murmur.")).toEqual(["Nephi", "Lemuel"]);
  });
  it("splits hyphenated and possessive names", () => {
    expect(namesIn("They join the Anti-Nephi-Lehies at Laban's house.")).toEqual(["Anti", "Nephi", "Lehies", "Laban"]);
  });
  it("finds quotations", () => {
    expect(quotesIn('He says “the good shepherd” calls.')).toEqual(["the good shepherd"]);
  });
});

describe("the real summaries", () => {
  it.each([
    ["ot", 39, 2000],
    ["nt", 27, 600],
    ["bofm", 15, 500],
    ["dc", 1, 250],
    ["pgp", 5, 30],
  ])("%s passes every check", async (volume, bookCount, minSentences) => {
    const { problems, books, sentences } = await checkVolume(process.cwd(), volume);
    expect(problems).toEqual([]);
    expect(books).toBe(bookCount);
    expect(sentences).toBeGreaterThan(minSentences);
  });
});

describe("mistakes are caught", () => {
  let root: string;
  const alma = () => join(root, "public/summaries/bofm/alma.json");

  beforeAll(async () => {
    // A copy of the data the checker reads, to break on purpose.
    root = await mkdtemp(join(tmpdir(), "summaries-"));
    await cp(join(process.cwd(), "public/scriptures/index.json"), join(root, "public/scriptures/index.json"));
    await cp(join(process.cwd(), "public/scriptures/bofm"), join(root, "public/scriptures/bofm"), { recursive: true });
    await cp(join(process.cwd(), "public/summaries"), join(root, "public/summaries"), { recursive: true });
  });

  async function breakAlma(change: (s: { chapters: { n: number; s: { text: string; from: number; to: number }[] }[] }) => void) {
    const original = await readFile(alma(), "utf8");
    const s = JSON.parse(original);
    change(s);
    await writeFile(alma(), JSON.stringify(s));
    try {
      return (await checkVolume(root, "bofm")).problems;
    } finally {
      await writeFile(alma(), original);
    }
  }

  it("a word the text never uses as a name", async () => {
    const problems = await breakAlma((s) => (s.chapters[36].s[1].text = "Alma tells Helaman about Philistia."));
    expect(problems.join("\n")).toMatch(/"Philistia" is not a name/);
  });

  it("words of book and volume titles are not stray names", async () => {
    const problems = await breakAlma((s) => (s.chapters[36].s[1].text = "Alma gives Helaman the records, like the Old Testament prophets."));
    expect(problems).toEqual([]);
  });

  it("skipped or missing verses", async () => {
    const problems = await breakAlma((s) => (s.chapters[0].s[0].to -= 1));
    expect(problems.join("\n")).toMatch(/alma 1:.*expected the next range to start/);
  });

  it("a range past the end of the chapter", async () => {
    const problems = await breakAlma((s) => (s.chapters[0].s.at(-1)!.to = 99));
    expect(problems.join("\n")).toMatch(/verse range doesn't exist/);
  });

  it("a quotation that isn't in the cited verses", async () => {
    const problems = await breakAlma((s) => (s.chapters[31].s[0].text = 'Alma teaches that "faith is a seed".'));
    expect(problems.join("\n")).toMatch(/isn't word for word/);
  });

  it("a chapter left out", async () => {
    const problems = await breakAlma((s) => s.chapters.pop());
    expect(problems.join("\n")).toMatch(/alma 63: no summary/);
  });
});
