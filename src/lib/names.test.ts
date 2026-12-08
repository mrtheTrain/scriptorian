import { describe, expect, it } from "vitest";
import { loadNames } from "./insights";
import { loadVerseIndex } from "./stats";
import { baseName, findName, nameAtVerse, nameFacts, namePath, namesakes } from "./names";
import { eastonKey, lookupEaston } from "./easton";

describe("names", () => {
  it("reads labels down to the name", () => {
    expect(baseName("Nephi (son of Lehi)")).toBe("Nephi");
    expect(baseName("Captain Moroni")).toBe("Moroni");
    expect(namePath("Nephi (son of Lehi)")).toBe("/names/Nephi%20(son%20of%20Lehi)");
  });

  it("resolves a tapped name to the namesake in that verse", async () => {
    const [data, index] = await Promise.all([loadNames(), loadVerseIndex()]);
    const label = (word: string, ...ref: [string, string, number, number]) => {
      const i = nameAtVerse(data, word, index.id(...ref));
      return i === null ? null : data.nodes[i][0];
    };
    expect(label("Nephi", "bofm", "1-ne", 3, 7)).toBe("Nephi (son of Lehi)");
    expect(label("Nephi", "bofm", "3-ne", 19, 4)).toBe("Nephi (disciple)");
    expect(label("Lehi", "bofm", "1-ne", 1, 5)).toBe("Lehi (father of Nephi)");
    expect(label("Moses", "ot", "ex", 3, 4)).toBe("Moses");
    // Not a name here: an ordinary word, or a name that isn't in this verse.
    expect(label("faith", "bofm", "alma", 32, 21)).toBeNull();
    expect(label("Moses", "bofm", "alma", 32, 21)).toBeNull();
  });

  it("finds a name by label or by its base name", async () => {
    const data = await loadNames();
    expect(data.nodes[findName(data, "Alma the Younger")!][0]).toBe("Alma the Younger");
    expect(findName(data, "Abraham")).not.toBeNull();
    expect(findName(data, "Nobody-at-all")).toBeNull();
    const nephi = findName(data, "Nephi (son of Lehi)")!;
    expect(namesakes(data, nephi).map((k) => data.nodes[k][0])).toContain("Nephi (disciple)");
  });

  it("gathers family, companions and books from the text", async () => {
    const [data, index] = await Promise.all([loadNames(), loadVerseIndex()]);
    const aaron = findName(data, "Aaron")!;
    const facts = nameFacts(data, index, aaron);
    expect(facts.inBible).toBe(true);
    expect(facts.companions.map(([k]) => data.nodes[k][0])).toContain("Moses");
    expect(facts.byBook.length).toBeGreaterThan(5);
    // Every relative is backed by a verse id in range.
    for (const r of [...facts.parents, ...facts.children, ...facts.siblings]) expect(r.verse).toBeLessThan(index.layout.total);
    const isaac = nameFacts(data, index, findName(data, "Isaac")!);
    expect(isaac.parents.map((p) => data.nodes[p.node][0])).toContain("Abraham");
    expect(isaac.children.map((p) => data.nodes[p.node][0])).toContain("Jacob");
    expect(nameFacts(data, index, findName(data, "Dinah")!).siblings.map((p) => data.nodes[p.node][0])).toContain("Joseph");
    expect(nameFacts(data, index, findName(data, "Nephi (son of Lehi)")!).inBible).toBe(false);
  });
});

describe("Easton's", () => {
  it("has articles for well-known Bible names", async () => {
    expect(eastonKey("Beth-lehem")).toBe("bethlehem");
    for (const name of ["Aaron", "Abraham", "Moses", "David", "Beth-lehem", "Jerusalem", "Abimelech"]) {
      const entries = await lookupEaston(name);
      expect(entries.length, name).toBeGreaterThan(0);
      expect(entries[0].p.join(" ").length, name).toBeGreaterThan(100);
    }
    expect((await lookupEaston("Bethlehem"))[0].m).toBe("house of bread");
  });
  it("keeps book and language articles out of name entries", async () => {
    for (const name of ["Isaiah", "Canaan", "Samuel", "Peter"])
      for (const e of await lookupEaston(name)) expect(e.p[0], name).not.toMatch(/^(?:The )?(?:Books?|Language|(?:First|Second) Epistle) of/);
  });
  it("has no article for Book of Mormon names", async () => {
    expect(await lookupEaston("Nephi")).toEqual([]);
    expect(await lookupEaston("Zarahemla")).toEqual([]);
  });
});
