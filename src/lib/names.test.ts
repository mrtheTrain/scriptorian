import { describe, expect, it } from "vitest";
import { loadNames } from "./insights";
import { loadVerseIndex } from "./stats";
import { baseName, findName, fullNamesWith, nameAtVerse, nameFacts, nameInText, namePath, namesakes, nameWord, nameWords, unsettled } from "./names";
import { loadBook } from "./scriptures";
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
    // A Book of Mormon man and a Bible figure of the same name.
    expect(label("Enos", "bofm", "enos", 1, 1)).toBe("Enos (son of Jacob)");
    expect(label("Enos", "ot", "gen", 4, 26)).toBe("Enos");
    expect(label("Noah", "bofm", "mosiah", 11, 1)).toBe("King Noah");
    expect(label("Noah", "bofm", "alma", 10, 22)).toBe("Noah");
    expect(label("Noah", "bofm", "3-ne", 22, 9)).toBe("Noah"); // "the waters of Noah"
    // Places and peoples of the Book of Mormon, and the Bible's.
    expect(label("Sidon", "bofm", "alma", 2, 15)).toBe("Sidon (river)");
    expect(label("Sidon", "nt", "matt", 11, 21)).toBe("Sidon");
    expect(label("Jerusalem", "bofm", "alma", 21, 2)).toBe("Jerusalem (Lamanite city)");
    expect(label("Jerusalem", "bofm", "1-ne", 1, 4)).toBe("Jerusalem");
    expect(label("Amalekites", "bofm", "alma", 21, 3)).toBe("Amalekites (Nephite dissenters)");
    expect(label("Ephraim", "bofm", "ether", 7, 9)).toBe("Ephraim (hill)");
    // Not a name here: an ordinary word, or a name that isn't in this verse.
    expect(label("faith", "bofm", "alma", 32, 21)).toBeNull();
    expect(label("Moses", "bofm", "alma", 32, 21)).toBeNull();
  });

  it("reads full names down to their words", () => {
    expect(baseName("Joseph Smith, Sen.")).toBe("Joseph Smith");
    expect(nameWords("A. Sidney Gilbert")).toEqual(["Sidney", "Gilbert"]);
    expect(nameWords("Alma the Younger")).toEqual(["Alma"]);
    expect(nameWord(["Newel K. Whitney", "person", "dc", []])).toBe("Newel");
    expect(nameWord(["New York", "place", "all", []])).toBe("York");
  });

  it("finds a name as the verse writes it", () => {
    const both = "Joseph Smith, Jun., Sidney Rigdon; and Joseph Smith, Sen., John Smith, Joseph Coe";
    expect(nameInText("Joseph Smith, Sen.", both)).toEqual(["Joseph Smith, Sen"]);
    expect(nameInText("Joseph Smith, Jun.", both)).toEqual(["Joseph Smith, Jun"]);
    expect(nameInText("Joseph Smith, Jun.", "my servant Joseph shall appoint")).toEqual(["Joseph"]);
    expect(nameInText("William W. Phelps", "and W. W. Phelps and Martin Harris")).toEqual(["W. W. Phelps"]);
    expect(nameInText("Martin Harris", "Mr. Harris was a resident")).toEqual(["Harris"]);
    expect(nameInText("Nephi (son of Lehi)", "I, Nephi")).toEqual(["Nephi"]);
  });

  it("opens the right card for either part of a full name", async () => {
    const [data, index] = await Promise.all([loadNames(), loadVerseIndex()]);
    /** The name found by tapping the nth `word` of a verse. */
    const tap = async (word: string, volume: string, book: string, chapter: number, verse: number, nth = 1) => {
      const text = (await loadBook(volume, book)).chapters[chapter - 1].verses[verse - 1];
      const m = [...text.matchAll(new RegExp(`\\b${word}\\b`, "g"))][nth - 1];
      const i = nameAtVerse(data, word, index.id(volume, book, chapter, verse), { before: text.slice(0, m.index), after: text.slice(m.index + word.length) });
      return i === null ? null : data.nodes[i][0];
    };
    expect(await tap("Joseph", "dc", "dc", 135, 3)).toBe("Joseph Smith, Jun.");
    expect(await tap("Smith", "dc", "dc", 135, 3)).toBe("Joseph Smith, Jun.");
    // Two Smiths in a verse: "the martyrdom of Joseph Smith the Prophet, and Hyrum Smith the Patriarch".
    expect(await tap("Smith", "dc", "dc", 135, 1, 1)).toBe("Joseph Smith, Jun.");
    expect(await tap("Smith", "dc", "dc", 135, 1, 2)).toBe("Hyrum Smith");
    expect(await tap("Hyrum", "dc", "dc", 135, 1, 2)).toBe("Hyrum Smith"); // "Hyrum was shot first"
    // The high council's list has five Smiths and three Johns.
    const smiths = await Promise.all([1, 2, 3, 4, 5].map((n) => tap("Smith", "dc", "dc", 102, 3, n)));
    expect(smiths).toEqual(["Joseph Smith, Jun.", "Joseph Smith, Sen.", "John Smith", "Samuel H. Smith", "Sylvester Smith"]);
    expect(await Promise.all([1, 2, 3].map((n) => tap("John", "dc", "dc", 102, 3, n)))).toEqual(["John Smith", "John Johnson", "John S. Carter"]);
    expect(await tap("Joseph", "dc", "dc", 124, 22)).toBe("Joseph Smith, Jun.");
    expect(await tap("William", "dc", "dc", 124, 87)).toBe("William");
    expect(await tap("Phelps", "dc", "dc", 82, 11)).toBe("William W. Phelps");
    expect(await tap("Harris", "pgp", "js-h", 1, 61, 2)).toBe("Martin Harris"); // "Mr. Harris"
    expect(await tap("York", "pgp", "js-h", 1, 3)).toBe("New York");
    // Two people named Lucy, and a maiden name that isn't her father's own.
    expect(await tap("Lucy", "pgp", "js-h", 1, 4, 1)).toBe("Lucy Smith");
    expect(await tap("Lucy", "pgp", "js-h", 1, 4, 2)).toBe("Lucy");
    expect(await tap("Mack", "pgp", "js-h", 1, 4, 1)).toBeNull();
    expect(await tap("Mack", "pgp", "js-h", 1, 4, 2)).toBe("Solomon Mack");
    expect(await tap("Smith", "pgp", "js-h", 1, 4, 1)).toBe("Joseph Smith, Sen.");
    // Without the words around it, a name several people in the verse share can't be told.
    expect(nameAtVerse(data, "Smith", index.id("dc", "dc", 102, 3))).toBeNull();
  });

  it("tells a father from the son who shares his name, in one verse", async () => {
    const [data, index] = await Promise.all([loadNames(), loadVerseIndex()]);
    const tap = async (word: string, volume: string, book: string, chapter: number, verse: number) => {
      const text = (await loadBook(volume, book)).chapters[chapter - 1].verses[verse - 1];
      return [...text.matchAll(new RegExp(`\\b${word}\\b`, "g"))].map((m) => {
        const i = nameAtVerse(data, word, index.id(volume, book, chapter, verse), { before: text.slice(0, m.index), after: text.slice(m.index + word.length) });
        return i === null ? null : data.nodes[i][0];
      });
    };
    expect(await tap("Alma", "bofm", "alma", 5, 3)).toEqual(["Alma the Younger", "Alma the Elder"]); // "I, Alma … my father, Alma"
    expect(await tap("Alma", "bofm", "mosiah", 28, 20)).toEqual(["Alma the Younger", "Alma the Elder"]);
    expect(await tap("Alma", "bofm", "mosiah", 27, 8)).toEqual(["Alma the Elder", "Alma the Younger"]);
    expect(await tap("Alma", "bofm", "alma", 5, 11)).toEqual(["Alma the Elder", "Alma the Elder"]);
    expect(await tap("Alma", "bofm", "mosiah", 24, 20)).toEqual(["Alma the Elder", "Alma (land)"]); // "they called the valley Alma"
    expect(await tap("Amos", "bofm", "4-ne", 1, 21)).toEqual(["Amos (son of Nephi)", "Amos (son of Amos)"]); // "his son Amos kept the record in his stead"
    expect(await tap("Nephi", "bofm", "3-ne", 1, 10)).toEqual(["Nephi (disciple)", "Nephi (son of Helaman)"]);
    expect(await tap("Nephi", "bofm", "hel", 11, 5)).toEqual(["Nephi (son of Helaman)", "Nephi"]); // "the words of Nephi … all the people of Nephi"
    expect(await tap("David", "nt", "luke", 2, 4)).toEqual(["David (land)", "David"]); // "the city of David … the house and lineage of David"
    expect(await tap("Ishmael", "ot", "gen", 28, 9)).toEqual(["Ishmael", "Ishmael"]);
    // Without the words around it, or from a copy saved before the list was added, it still finds one of them.
    expect(nameAtVerse({ nodes: data.nodes, family: data.family }, "Alma", index.id("bofm", "alma", 5, 3), { before: "I, ", after: "" })).not.toBeNull();
  });

  it("points between a full name and the verses that give only part of it", async () => {
    const data = await loadNames();
    const labels = (list: number[]) => list.map((k) => data.nodes[k][0]);
    expect(data.nodes[findName(data, "Rigdon")!][0]).toBe("Sidney Rigdon");
    expect(findName(data, "Johnson")).toBeNull();
    // Links and connections saved before these were told apart still open the right people.
    expect(data.nodes[findName(data, "Amos", "bofm")!][0]).toBe("Amos (son of Nephi)");
    expect(data.nodes[findName(data, "Amos", "ot")!].slice(0, 3)).toEqual(["Amos", "person", "ot"]);
    expect(data.nodes[findName(data, "Zedekiah", "bofm")!].slice(0, 3)).toEqual(["Zedekiah", "person", "ot"]); // the king
    expect(labels(fullNamesWith(data, "Johnson"))).toEqual(expect.arrayContaining(["John Johnson", "Luke Johnson", "Lyman Johnson", "Aaron Johnson"]));
    expect(labels(namesakes(data, findName(data, "Joseph Smith, Sen.")!))).toEqual(["Joseph Smith, Jun."]);
    expect(labels(namesakes(data, findName(data, "Oliver")!))).toEqual(["Oliver Cowdery", "Oliver Granger"]);
    expect(labels(unsettled(data, findName(data, "Oliver Cowdery")!))).toEqual(["Oliver"]);
    expect(unsettled(data, findName(data, "Alma the Younger")!)).toEqual([]);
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
