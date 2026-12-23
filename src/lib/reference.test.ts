import { beforeAll, describe, expect, it } from "vitest";
import { parseReference, referenceLabel, referencePath, referencesIn } from "./reference";
import { loadLayout, type LayoutBook } from "./stats";

let books: LayoutBook[];
beforeAll(async () => {
  books = (await loadLayout()).books;
});
const path = (s: string) => {
  const r = parseReference(s, books);
  return r && !r.problem ? referencePath(r) : null;
};

describe("parseReference", () => {
  it.each([
    ["Alma 32:21", "/bofm/alma/32#v21"],
    ["alma 32", "/bofm/alma/32"],
    ["alma 32 21", "/bofm/alma/32#v21"],
    ["Alma 32:21-23", "/bofm/alma/32#v21"],
    ["Alma 32:21–23, 26", "/bofm/alma/32#v21"],
    ["Alma 32-34", "/bofm/alma/32"],
    ["1 Ne. 3:7", "/bofm/1-ne/3#v7"],
    ["1ne 3.7", "/bofm/1-ne/3#v7"],
    ["First Nephi 3:7", "/bofm/1-ne/3#v7"],
    ["III Nephi 11", "/bofm/3-ne/11"],
    ["2 Cor 5:17", "/nt/2-cor/5#v17"],
    ["John 3:16", "/nt/john/3#v16"],
    ["1 John 4:8", "/nt/1-jn/4#v8"],
    ["1 jn 4:8", "/nt/1-jn/4#v8"],
    ["Psalm 23", "/ot/ps/23"],
    ["Ps. 23:1", "/ot/ps/23#v1"],
    ["Isaiah 53:5", "/ot/isa/53#v5"],
    ["Is 53", "/ot/isa/53"],
    ["Song of Solomon 2:1", "/ot/song/2#v1"],
    ["Phil 4:13", "/nt/philip/4#v13"],
    ["Jude 3", "/nt/jude/1#v3"],
    ["Enos 1", "/bofm/enos/1"],
    ["Words of Mormon 1:7", "/bofm/w-of-m/1#v7"],
    ["D&C 76:22", "/dc/dc/76#v22"],
    ["D & C 4", "/dc/dc/4"],
    ["dc 121:7", "/dc/dc/121#v7"],
    ["Section 89", "/dc/dc/89"],
    ["Doctrine and Covenants 1", "/dc/dc/1"],
    ["JS-H 1:17", "/pgp/js-h/1#v17"],
    ["Joseph Smith—History 1:17", "/pgp/js-h/1#v17"],
    ["Articles of Faith 13", "/pgp/a-of-f/1#v13"],
    ["Alma", "/bofm/alma"],
  ])("%s", (typed, to) => {
    expect(path(typed)).toBe(to);
  });

  it("opens every book from its own title and id", () => {
    for (const b of books) {
      expect(path(`${b.t} 1:1`)).toBe(`/${b.v}/${b.b}/1#v1`);
      expect(path(`${b.b} 1:1`), b.b).toBe(`/${b.v}/${b.b}/1#v1`);
    }
  });

  it("leaves ordinary searches alone", () => {
    for (const s of ["", "faith", "faith hope charity", "feeling far from God", "“still small voice”", "H157", "G26", "the 12", "forty 2", "mor 7", "constructor 1", "is", "12"]) {
      expect(parseReference(s, books), s).toBeNull();
    }
  });

  it("says so when a book has no such chapter or verse", () => {
    expect(parseReference("Alma 99", books)?.problem).toBe("Alma has 63 chapters.");
    expect(parseReference("D&C 200", books)?.problem).toBe("Doctrine and Covenants has 138 sections.");
    expect(parseReference("Alma 32:99", books)?.problem).toBe("Alma 32 has 43 verses.");
    expect(referencePath(parseReference("Alma 32:99", books)!)).toBe("/bofm/alma/32");
  });

  it("labels what it found", () => {
    expect(["alma 5:14", "1 ne 3", "job"].map((s) => referenceLabel(parseReference(s, books)!))).toEqual(["Alma 5:14", "1 Nephi 3", "Job"]);
  });
});

describe("referencesIn", () => {
  const found = (text: string) => referencesIn(text, books).map((r) => `${referencePath(r)}${r.end ? `-${r.end}` : ""}`);
  it.each([
    ["How does this compare with Hebrews 11:1?", ["/nt/heb/11#v1"]],
    ["What is 3 Nephi 12 about?", ["/bofm/3-ne/12"]],
    ["Is alma 32:21 like D&C 76:50-70?", ["/bofm/alma/32#v21", "/dc/dc/76#v50-70"]],
    ["And Joseph Smith—History 1:11?", ["/pgp/js-h/1#v11"]],
    ["Is Is 53:5 quoted?", ["/ot/isa/53#v5"]],
    ["Compare 1 John 4:8 and John 3:16.", ["/nt/1-jn/4#v8", "/nt/john/3#v16"]],
  ])("finds the passages named in %j", (text, paths) => expect(found(text)).toEqual(paths));
  it.each(["What is the seed?", "Who are the 12 disciples?", "What did faith mean in 1828?", "What does Job say?", "Is 3 a holy number?", "Alma 99:1?"])("finds none in %j", (text) => expect(found(text)).toEqual([]));
});
