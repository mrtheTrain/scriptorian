/**
 * What the companion is given for real questions, on the real data. These pin sources an answer can't do without;
 * the meaning model is off in tests, so they hold without it too.
 */
import { describe, expect, it } from "vitest";
import { askedWords, gather, intentOf, passagesOf, type AskScope, type Turn } from "./askSources";

const chapter = (at: string, heading: string): AskScope => {
  const [volume, book, c, v] = at.split(".");
  return { kind: "chapter", volume, book, chapter: Number(c), verse: v ? Number(v) : undefined, heading };
};
const item = (i: string, heading: string): AskScope => ({ kind: "item", item: i, heading });
const ALL: AskScope = { kind: "all", heading: "the scriptures" };
async function given(scope: AskScope, question: string, before: Turn[] = []) {
  const s = await gather(scope, question, before);
  return { s, has: new Set([...passagesOf(s).map((p) => p.ref), ...s.facts.map((f) => f.item ?? f.label)]) };
}

describe("askedWords", () => {
  it.each([
    ["What do the key words in this verse mean?", []],
    ["Where else do the scriptures say something like this?", []],
    ["Which ideas come back again and again in this chapter?", []],
    ["What is the seed?", ["seed"]],
    ["What does it mean to be born again?", ["born"]],
    ["What does charity mean in Greek?", ["charity"]],
  ])("%j is about %j", (q, words) => expect(askedWords(q)).toEqual(words));
  it("keeps a word about asking when the chapter itself is about it", () => {
    expect(askedWords("What is the word?", (w) => w === "word")).toEqual(["word"]);
  });
  it("tells kinds of question apart", () => {
    expect(intentOf("What did this mean in 1828?")).toMatchObject({ meaning: true, elsewhere: false, built: false });
    expect(intentOf("How is this chapter put together?")).toMatchObject({ built: true });
    expect(intentOf("Who is speaking here, and to whom?")).toMatchObject({ speaker: true });
  });
});

describe("gather", () => {
  it.each<[string, AskScope, string, string[]]>([
    ["a passage named in the question", chapter("bofm.alma.32", "Alma 32"), "How does this compare with Hebrews 11:1?", ["nt.heb.11.1"]],
    ["verses close to the chosen one", chapter("bofm.alma.32.21", "Alma 32"), "Where else do the scriptures say something like this?", ["nt.heb.11.1", "bofm.ether.12.6"]],
    ["definitions of a verse's own words", chapter("nt.heb.11.1", "Hebrews 11"), "What do the key words in this verse mean?", ["word:substance", "word:evidence", "root:G5287", "root:G4102G"]],
    ["the Hebrew of a verse", chapter("ot.gen.1.1", "Genesis 1"), "What does the Hebrew say here?", ["root:H1254A"]],
    ["who someone is, in every spelling", chapter("bofm.alma.13", "Alma 13"), "Who was Melchizedek?", ["name:Melchizedek", "ot.gen.14.18", "nt.heb.7.1"]],
    ["the same words in another book", chapter("bofm.2-ne.12", "2 Nephi 12"), "Where else is this chapter found?", ["ot.isa.2.4"]],
    ["how a chapter is built", chapter("bofm.alma.36", "Alma 36"), "How is this chapter put together?", ["Mirrored verses"]],
    ["who was speaking before it began", chapter("bofm.3-ne.13", "3 Nephi 13"), "Who is speaking here, and to whom?", ["bofm.3-ne.12.1"]],
    ["the word behind an English one", item("word:charity", "charity"), "How is this word used?", ["word:charity", "root:G0026", "nt.1-cor.13.4", "bofm.moro.7.47"]],
    ["all the scriptures", ALL, "Which verses speak of a still small voice?", ["ot.1-kgs.19.12", "bofm.1-ne.17.45", "dc.dc.85.6"]],
  ])("finds %s", async (_, scope, question, needs) => {
    const { has } = await given(scope, question);
    expect(needs.filter((n) => !has.has(n))).toEqual([]);
  });

  it("lays a chapter beside the one that shares its words, and says where they part", async () => {
    const { s } = await given(chapter("bofm.2-ne.12", "2 Nephi 12"), "Where else is this chapter found, and what is different?");
    const beside = s.facts.find((f) => f.label === "Beside Isaiah 2, word by word")!.text;
    expect(beside).toContain("The very same words: verses 1, 3, 4,");
    expect(beside).toContain("[bofm.2-ne.12.16] beside [ot.isa.2.16]: only here “the sea, and upon all the ships of”");
    expect(beside.length).toBeLessThan(2000);
    // A chapter that shares only a verse or two with another isn't a second telling of it.
    const { s: alma } = await given(chapter("bofm.alma.32", "Alma 32"), "How does this compare with Hebrews 11:1?");
    expect(alma.facts.some((f) => f.label.startsWith("Beside"))).toBe(false);
  });

  it("looks where the person asked about is named", async () => {
    const { has } = await given(chapter("ot.ps.23", "Psalm 23"), "Does Jesus ever call himself the shepherd?");
    expect(has.has("nt.john.10.11")).toBe(true);
    expect(has.has("nt.john.10.14")).toBe(true);
    const { has: amulek } = await given(ALL, "What does Amulek say about the atonement?");
    expect(["bofm.alma.34.9", "bofm.alma.34.10"].filter((r) => !amulek.has(r))).toEqual([]);
  });

  it("gives the open chapter whole and first, and no verse twice", async () => {
    const { s } = await given(chapter("bofm.alma.32.21", "Alma 32"), "What is the seed?");
    expect(s.groups[0]).toMatchObject({ kind: "here" });
    expect(s.groups[0].passages).toHaveLength(43);
    const refs = passagesOf(s).map((p) => p.ref);
    expect(new Set(refs).size).toBe(refs.length);
    for (const r of refs) expect(r).toMatch(/^[a-z]+\.[a-z0-9-]+\.\d+\.\d+$/);
  });

  it("doesn't look up verses about keys for “key words”", async () => {
    const { has } = await given(chapter("bofm.alma.32.21", "Alma 32"), "What do the key words in this verse mean?");
    expect(has.has("ot.isa.22.22")).toBe(false);
    expect(has.has("nt.rev.3.7")).toBe(false);
  });

  it("lets a short follow-up lean on the question and answer before it", async () => {
    const before = [{ question: "What is the seed?", answer: "The seed is the word [bofm.alma.32.28], as in the parable [nt.luke.8.11]." }];
    const { s } = await given(chapter("bofm.alma.32", "Alma 32"), "Does Jesus ever say that?", before);
    expect(s.groups.find((g) => g.kind === "earlier")?.passages.map((p) => p.ref)).toEqual(["nt.luke.8.11"]);
    expect(s.groups.some((g) => g.why.includes("“seed”"))).toBe(true);
  });

  it("stays small enough for the free tier, even beside the longest chapter", async () => {
    const { s } = await given(chapter("ot.ps.119", "Psalm 119"), "Where else do the scriptures say something like this?");
    expect(passagesOf(s).reduce((n, p) => n + p.text.length, 0) / 4).toBeLessThan(12000);
  });
});
