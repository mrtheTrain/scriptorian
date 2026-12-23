import { describe, expect, it } from "vitest";
import { allTags, connectionsWith, itemLabel, itemPath, nameItem, notesOn, parseItem, parseRef, parseTags, passageLabel, sameItem, verseItem, wordItem, type Connection, type Note, type Notebook } from "./notebook";
import { entries, notebookCsv } from "./notebookView";
import { closeVerses, findItems } from "./findItems";
import { loadNames } from "./insights";
import { nodePath } from "./names";
import { loadVerseIndex } from "./stats";

const saved = (id: string, day: number, over: object = {}) => ({ id, text: "", tags: [] as string[], createdAt: new Date(2026, 0, day), updatedAt: new Date(2026, 0, day), waiting: false, ...over });
const note = (id: string, day: number, ref: string, over: object = {}) => ({ ...saved(id, day, over), ref }) as Note;
const connection = (id: string, day: number, items: string[], over: object = {}) => ({ ...saved(id, day, over), items }) as Connection;

const NB: Notebook = {
  notes: [
    note("a", 3, "bofm.alma.32.21", { text: "Faith is hope for things not seen", tags: ["faith"] }),
    note("b", 1, "nt.heb.11.1", { endRef: "nt.heb.11.3", text: "Substance and evidence", tags: ["Faith", "hope"] }),
  ],
  connections: [connection("c", 2, ["verse:bofm.alma.32.21", "verse:nt.heb.11.1", "word:faith", "name:Alma"], { text: "Two teachers, one definition", tags: ["faith"] })],
  highlights: new Map([["ot.gen.1.1", { ref: "ot.gen.1.1", color: "blue", updatedAt: new Date(2026, 0, 4), waiting: false }]]),
};

describe("what a connection holds", () => {
  it("reads back every kind of item, and refuses what isn't one", async () => {
    const index = await loadVerseIndex();
    expect(itemLabel(verseItem("bofm", "alma", 32, 21, 23), index)).toBe("Alma 32:21–23");
    expect(itemPath("verse:bofm.alma.32.21-23")).toBe("/bofm/alma/32#v21");
    expect(wordItem("Faith,")).toBe("word:faith");
    expect(wordItem("Lord’s")).toBe("word:lord");
    expect(wordItem("two words")).toBeNull();
    expect(itemPath("word:faith")).toBe("/word/faith");
    expect(itemPath("root:G26")).toBe("/root/G26");
    for (const bad of ["", "verse:alma 32:21", "word:Faith!", "root:X1", "name:", "name:a|b", "other:x"]) expect(parseItem(bad), bad).toBeNull();
  });

  it("can hold every name in the scriptures, and finds its page again", async () => {
    const names = await loadNames();
    for (let i = 0; i < names.nodes.length; i++) {
      const path = nodePath(names, i);
      const item = nameItem(path);
      expect(parseItem(item), item).not.toBeNull();
      expect(itemPath(item)).toBe(path);
    }
  });

  it("knows overlapping passages and other spellings of a Strong's number as the same thing", () => {
    expect(sameItem("verse:bofm.alma.32.21-23", "verse:bofm.alma.32.22")).toBe(true);
    expect(sameItem("verse:bofm.alma.32.21-23", "verse:bofm.alma.32.24")).toBe(false);
    expect(sameItem("root:G26", "root:G0026")).toBe(true);
    expect(sameItem("word:faith", "name:faith")).toBe(false);
  });

  it("finds a verse's notes, those on its passage included, and its connections", () => {
    const at = { volume: "nt", book: "heb", chapter: 11 };
    expect(notesOn(NB.notes, { ...at, verse: 2 }).map((n) => n.id)).toEqual(["b"]);
    expect(notesOn(NB.notes, { ...at, verse: 4 })).toEqual([]);
    expect(connectionsWith(NB.connections, "word:faith")).toHaveLength(1);
    expect(connectionsWith(NB.connections, "verse:nt.heb.11.2")).toHaveLength(0);
  });
});

describe("tags", () => {
  it("are split at commas, spelled as before, and never repeated", () => {
    expect(parseTags("faith, Come Follow Me , #hope,faith,,")).toEqual(["faith", "Come Follow Me", "hope"]);
    expect(parseTags("FAITH", ["faith"])).toEqual(["faith"]);
    expect(parseTags("x".repeat(50))[0]).toHaveLength(30);
    expect(parseTags(Array.from({ length: 40 }, (_, i) => `t${i}`).join(","))).toHaveLength(20);
    expect(allTags(NB)[0]).toEqual(["faith", 2]);
  });
});

describe("the notebook page's list", () => {
  it("orders by date or by place in the scriptures", async () => {
    const index = await loadVerseIndex();
    const ids = (order: "newest" | "scripture") => entries(NB, index, { show: "all", order }).map((e) => (e.kind === "note" ? e.note.id : e.kind === "connection" ? e.connection.id : e.highlight.ref));
    expect(ids("newest")).toEqual(["ot.gen.1.1", "a", "c", "b"]);
    expect(ids("scripture")).toEqual(["ot.gen.1.1", "c", "b", "a"]);
  });

  it("searches words, tags and references, and filters by tag and color", async () => {
    const index = await loadVerseIndex();
    const found = (over: object) => entries(NB, index, { show: "all", order: "newest", ...over }).length;
    expect(found({ q: "hebrews 11" })).toBe(2); // the note, and the connection it is in
    expect(found({ q: "evidence" })).toBe(1);
    expect(found({ tag: "faith" })).toBe(3);
    expect(found({ show: "highlights", color: "blue" })).toBe(1);
    expect(found({ show: "highlights", color: "pink" })).toBe(0);
    expect(found({ q: "nothing like this" })).toBe(0);
  });

  it("survives a verse that isn't in the scriptures", async () => {
    const index = await loadVerseIndex();
    const odd = { ...NB, notes: [note("z", 9, "bofm.nowhere.1.1", { text: "x" })] };
    expect(entries(odd, index, { show: "all", order: "scripture" }).at(-1)?.at).toBe(Infinity);
  });

  it("exports what is shown", async () => {
    const index = await loadVerseIndex();
    const { header, rows } = notebookCsv(entries(NB, index, { show: "all", order: "newest" }), index);
    expect(rows.every((r) => r.length === header.length)).toBe(true);
    expect(rows[2][2]).toBe("Alma 32:21; Hebrews 11:1; faith; Alma");
    expect(rows[3][2]).toBe("Hebrews 11:1–3");
  });

  it("writes a passage from its parts", async () => {
    expect(passageLabel(parseRef("bofm.alma.32.21", "bofm.alma.32.23"), await loadVerseIndex())).toBe("Alma 32:21–23");
  });
});

describe("finding things to connect", () => {
  it.each([
    ["Alma 32:21", "verse:bofm.alma.32.21"],
    ["alma 32:21-23", "verse:bofm.alma.32.21-23"],
    ["heb 11:1–999", "verse:nt.heb.11.1-40"],
    ["faith", "word:faith"],
    ["Moroni", "name:Captain Moroni"], // the one the text names most, with the other after him (below)
    ["Joseph Smith", "name:Joseph Smith"],
    ["G26", "root:G"],
  ])("%s", async (typed, first) => {
    expect((await findItems(typed)).items[0]).toMatch(new RegExp("^" + first));
  });
  it("offers everyone who shares a name", async () => {
    const { items } = await findItems("Moroni");
    expect(items.filter((i) => i.startsWith("name:")).length).toBeGreaterThan(1);
  });
  it("asks for a verse when only a chapter is given, and finds nothing in nonsense", async () => {
    expect(await findItems("Alma 32")).toMatchObject({ hint: expect.stringMatching(/Alma 32:1/) });
    expect((await findItems("zzqqx")).items).toEqual([]);
    expect((await findItems("?!")).items).toEqual([]);
  });
  it("offers verses close to those gathered, never one already there", async () => {
    const have = ["verse:bofm.alma.32.21"];
    const close = await closeVerses(have);
    expect(close).toHaveLength(5);
    expect(new Set(close).size).toBe(5);
    expect(close).not.toContain(have[0]);
    expect(await closeVerses(["word:faith"])).toEqual([]);
  });
});
