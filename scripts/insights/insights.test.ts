/**
 * Data tests for the Insights builders: they run on the real scripture text and check facts that
 * must stay true however the heuristics are tuned.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { isContentWord } from "../../src/lib/textstats";
import { loadCorpus, parseNumber } from "./corpus.mjs";
import { deity, questions, themes, unique } from "./simple.mjs";
import { timeline } from "./timeline.mjs";
import { quotations } from "./quotations.mjs";
import { chiasmus } from "./chiasmus.mjs";
import { names } from "./names.mjs";
import { money } from "./money.mjs";
import { commandments, conversations, fingerprints, formulas, narrators, nature, newWords, numbers, phrases } from "./more.mjs";

type Corpus = Awaited<ReturnType<typeof loadCorpus>>;
let corpus: Corpus;
const ref = (id: number) => {
  const v = corpus.verses[id];
  return `${corpus.books[v.book].b} ${v.chapter}:${v.verse}`;
};
const bookIndex = (b: string) => corpus.books.findIndex((x) => x.b === b);

beforeAll(async () => {
  corpus = await loadCorpus();
});

describe("corpus", () => {
  it("loads every verse in canonical order", () => {
    expect(corpus.verses.length).toBe(41995);
    expect(ref(0)).toBe("gen 1:1");
    expect(corpus.verses.every((v, i) => v.id === i)).toBe(true);
  });
  it("gives chapter ranges that match the books", () => {
    const [first, last] = corpus.chapterRange(bookIndex("alma"), 36);
    expect(ref(first)).toBe("alma 36:1");
    expect(ref(last)).toBe("alma 36:30");
  });
});

describe("parseNumber", () => {
  it.each([
    ["thirty and fourth", 34],
    ["four hundred and twenty", 420],
    ["six hundred", 600],
    ["hundred and seventy and nine", 179],
    ["seventy", 70],
    ["ninety and first", 91],
    ["two thousand", 2000],
  ])("%s = %i", (text, n) => expect(parseNumber(text)).toBe(n));
  it("rejects words that aren't numbers", () => {
    expect(parseNumber("faith")).toBeNull();
  });
});

describe("timeline", () => {
  let events: [number, string, number, number, number][];
  beforeAll(() => {
    events = timeline(corpus).events as typeof events;
  });
  const at = (r: string) => events.filter((e) => ref(e[0]) === r);
  it("uses the text's own anchors", () => {
    expect(at("3-ne 1:1").map((e) => e[3])).toContain(600);
    expect(at("3-ne 2:6").map((e) => e[3])).toContain(609);
    expect(at("3-ne 2:7").map((e) => e[3])).toContain(609);
    expect(at("mosiah 29:46").map((e) => e[3])).toContain(509);
  });
  it("dates the small plates from Lehi and the end of the record from the sign", () => {
    expect(at("jacob 1:1").map((e) => e[3])).toEqual([55]);
    expect(at("omni 1:5").map((e) => e[3])).toContain(320);
    expect(at("moro 10:1").map((e) => e[3])).toContain(1020);
  });
  it("marks the six-hundred-year prophecies as foretold", () => {
    expect(at("1-ne 10:4")[0][4]).toBe(1);
    expect(at("3-ne 1:1")[0][4]).toBe(0);
  });
  it("keeps every year inside the record's span", () => {
    for (const e of events) expect(e[3]).toBeGreaterThan(0), expect(e[3]).toBeLessThanOrEqual(1030);
  });
});

describe("quotations", () => {
  it("puts Isaiah ↔ 2 Nephi at the top", () => {
    const q = quotations(corpus);
    const [a, b] = q.pairs[0];
    expect([corpus.books[a].b, corpus.books[b].b].sort()).toEqual(["2-ne", "isa"]);
  });
  it("finds Malachi in 3 Nephi and the Sermon on the Mount", () => {
    const q = quotations(corpus);
    const pairs = new Set(q.pairs.map(([a, b]) => [corpus.books[a].b, corpus.books[b].b].sort().join("~")));
    expect(pairs.has(["3-ne", "mal"].sort().join("~"))).toBe(true);
    expect(pairs.has(["3-ne", "matt"].sort().join("~"))).toBe(true);
  });
  it("never pairs a book with itself", () => {
    const q = quotations(corpus);
    for (const p of q.passages) expect(corpus.verses[p[0]].book).not.toBe(corpus.verses[p[2]].book);
  });
});

describe("chiasmus", () => {
  it("finds Luke 9:24 among the mirrored verses", () => {
    const c = chiasmus(corpus, isContentWord);
    expect(c.small.some(([id]) => ref(id) === "luke 9:24")).toBe(true);
    for (const [, , words] of c.small) expect(new Set(words).size).toBeGreaterThanOrEqual(3);
  });
});

describe("names", () => {
  let nm: ReturnType<typeof names>;
  beforeAll(() => {
    nm = names(corpus);
  });
  const find = (label: string) => nm.nodes.find((n) => n[0] === label);
  it("tells Book of Mormon namesakes apart", () => {
    for (const label of ["Nephi (son of Lehi)", "Nephi (son of Helaman)", "Alma the Elder", "Alma the Younger", "Captain Moroni", "Moroni (son of Mormon)"]) expect(find(label), label).toBeTruthy();
  });
  it("sorts people, places and peoples", () => {
    expect(find("Jerusalem")?.[1]).toBe("place");
    expect(find("Lamanites")?.[1]).toBe("people");
    expect(find("Moses")?.[1]).toBe("person");
  });
  it("records family lines from the text", () => {
    const helaman = nm.nodes.findIndex((n) => n[0] === "Helaman (son of Alma)");
    const alma = nm.nodes.findIndex((n) => n[0] === "Alma the Younger");
    expect(nm.family.some(([c, p]) => c === helaman && p === alma)).toBe(true);
  });
  it("gives every node verses in order", () => {
    for (const n of nm.nodes) expect([...n[3]].sort((a, b) => a - b), n[0]).toEqual(n[3]);
  });

  describe("for a father and son who share one", () => {
    const at = (label: string) => nm.nodes.filter((n) => n[0] === label && n[2] === "bofm").flatMap((n) => n[3].map(ref));

    it("knows the father in the chapters about his son", () => {
      expect(at("Alma the Elder")).toEqual(expect.arrayContaining(["mosiah 27:14", "mosiah 28:20", "mosiah 29:47", "alma 4:4", "alma 5:3", "alma 5:11", "3-ne 5:12"]));
      expect(at("Alma the Younger")).toEqual(expect.arrayContaining(["mosiah 28:20", "alma 5:3", "hel 5:41", "ether 12:13"]));
      for (const r of ["mosiah 27:14", "alma 5:11"]) expect(at("Alma the Younger"), r).not.toContain(r);
      expect(at("Helaman (son of Alma)")).toContain("hel 2:2");
      expect(at("Lehi (father of Nephi)")).toContain("hel 8:22"); // "Our father Lehi was driven out of Jerusalem"
      expect(at("Lehi (commander)")).toContain("alma 62:32");
      expect(at("Nephi (disciple)")).toContain("3-ne 1:23");
    });

    it("leaves a verse alone when the text doesn't say which", () => {
      expect(at("Alma")).toEqual(["hel 4:21"]); // "the prophecies of Alma"
      expect(at("Joseph")).toEqual(["2-ne 25:21"]); // promised to Lehi's son and to Joseph of Egypt (2 Nephi 3:3, 16)
    });

    it("doesn't take the people or plates of Nephi for the Nephi of that chapter", () => {
      expect(at("Nephi")).toEqual(expect.arrayContaining(["hel 3:1", "3-ne 11:1", "3-ne 26:11", "4-ne 1:43"]));
      expect(at("Nephi (son of Helaman)")).not.toContain("hel 3:1");
      expect(at("Nephi (son of Nephi)")).toEqual(["4-ne 1:19", "4-ne 1:21"]);
      expect(at("Nephi (son of Lehi)")).toEqual(expect.arrayContaining(["2-ne 5:9", "jacob 1:14"])); // his own people, in his own day
    });

    it("tells Lehi's sons Jacob and Joseph from the patriarchs", () => {
      const old = (name: string) => nm.nodes.find((n) => n[0] === name && n[2] === "ot")![3].map(ref);
      expect(at("Joseph (brother of Nephi)")).toEqual(expect.arrayContaining(["1-ne 18:7", "2-ne 3:1", "2-ne 3:22", "2-ne 3:25", "alma 3:6"]));
      expect(old("Joseph")).toEqual(expect.arrayContaining(["2-ne 3:6", "2-ne 3:16", "jacob 2:25", "alma 46:24"]));
      expect(old("Jacob")).toEqual(expect.arrayContaining(["1-ne 21:26", "2-ne 12:3", "alma 46:26", "3-ne 10:17"])); // "the Mighty One of Jacob"
      expect(at("Jacob (brother of Nephi)")).not.toContain("1-ne 21:26");
      expect(at("Jacob (Zoramite leader)")).toContain("alma 52:20");
      expect(at("King Jacob")).toEqual(["3-ne 7:9", "3-ne 7:12", "3-ne 9:9"]);
    });

    it("links the son to his father where the verse says so", () => {
      const links = nm.family.map(([c, p, v]) => `${nm.nodes[c][0]} < ${nm.nodes[p][0]} ${ref(v)}`);
      expect(links).toEqual(expect.arrayContaining(["Alma the Younger < Alma the Elder mosiah 28:20", "Helaman (son of Helaman) < Helaman (son of Alma) hel 2:2", "Nephi (disciple) < Nephi (son of Helaman) 3-ne 1:10"]));
    });
  });

  describe("for a Book of Mormon man who shares a Bible figure's name", () => {
    /** An entry's verses, as "alma 5:4", only those in the Book of Mormon when `bofm`. */
    const at = (label: string, volume: string, bofm = false) =>
      nm.nodes.filter((n) => n[0] === label && n[2] === volume).flatMap((n) => n[3].filter((id) => !bofm || corpus.books[corpus.verses[id].book].v === "bofm").map(ref));

    it("tells Enos the son of Jacob from Enos the son of Seth", () => {
      expect(at("Enos (son of Jacob)", "bofm")).toEqual(["jacob 7:27", "enos 1:1", "enos 1:5", "enos 1:6", "enos 1:11", "enos 1:17", "enos 1:19", "jarom 1:1"]);
      expect(at("Enos", "all")).toEqual(expect.arrayContaining(["gen 4:26", "luke 3:38", "dc 107:44", "moses 6:13"]));
      expect(at("Enos", "all", true)).toEqual([]);
    });

    it("tells King Noah and the Jaredite Noah from Noah of the flood", () => {
      expect(at("King Noah", "bofm")).toEqual(expect.arrayContaining(["mosiah 7:9", "mosiah 11:1", "mosiah 29:18", "alma 5:4", "alma 25:4", "alma 43:13"]));
      expect(at("Noah (son of Corihor)", "bofm")).toEqual(["ether 7:14", "ether 7:15", "ether 7:18", "ether 7:19", "ether 7:20", "ether 7:21"]);
      expect(at("Noah", "all", true)).toEqual(["alma 10:22", "3-ne 22:9", "ether 6:7"]); // "by flood", "the waters of Noah", "the ark of Noah"
    });

    it("tells the Aarons apart, and leaves open the one the text doesn't settle", () => {
      expect(at("Aaron (son of Mosiah)", "bofm")).toEqual(expect.arrayContaining(["mosiah 27:34", "alma 20:2", "alma 22:1", "alma 31:32"]));
      expect(at("Aaron (Lamanite king)", "bofm")).toEqual(["morm 2:9"]);
      expect(at("Aaron (son of Heth)", "bofm")).toEqual(["ether 1:15", "ether 1:16", "ether 10:31"]);
      expect(at("Aaron (land)", "bofm")).toEqual(["alma 8:13", "alma 50:14"]);
      expect(at("Aaron", "bofm")).toEqual(["moro 9:17"]); // "the army of Aaron"
      expect(at("Aaron", "all", true)).toEqual([]);
    });

    it("tells apart Seth, Shem, Isaiah and Jeremiah, and keeps the prophets where they are quoted", () => {
      expect(at("Seth (son of Shiblon)", "bofm")).toEqual(["ether 1:10", "ether 1:11", "ether 11:9"]);
      expect(at("Shem (commander)", "bofm")).toEqual(["morm 6:14"]);
      expect(at("Shem (land)", "bofm")).toEqual(["morm 2:20", "morm 2:21"]);
      for (const name of ["Seth", "Shem"]) expect(at(name, "all", true), name).toEqual([]);
      for (const name of ["Isaiah", "Jeremiah"]) {
        expect(at(`${name} (disciple)`, "bofm"), name).toEqual(["3-ne 19:4"]);
        expect(at(name, "all", true), name).toContain("hel 8:20");
        expect(at(name, "all", true), name).not.toContain("3-ne 19:4");
      }
    });

    it("links each to his own family", () => {
      const links = nm.family.map(([c, p]) => `${nm.nodes[c][0]} < ${nm.nodes[p][0]}`);
      expect(links).toEqual(expect.arrayContaining(["Shem < Noah", "Limhi < King Noah", "Cohor < Noah (son of Corihor)", "Aaron (son of Heth) < Heth", "Eleazar < Aaron"]));
      for (const wrong of ["Limhi < Noah", "Cohor < Noah", "Aaron < Heth", "Ahah < Seth"]) expect(links).not.toContain(wrong);
    });
  });

  describe("for places and peoples who share a name", () => {
    const entry = (label: string, volume: string) => nm.nodes.find((n) => n[0] === label && n[2] === volume);
    const at = (label: string, volume = "bofm") => (entry(label, volume)?.[3] ?? []).map(ref);
    /** The verses an entry of the whole scriptures has in the Book of Mormon. */
    const inBofm = (label: string, volume = "all") => (entry(label, volume)?.[3] ?? []).filter((id) => corpus.books[corpus.verses[id].book].v === "bofm").map(ref);

    it("tells the Book of Mormon's places from the Bible's", () => {
      expect(at("Sidon (river)")).toHaveLength(28);
      expect(at("Sidon (river)")).toEqual(expect.arrayContaining(["alma 2:15", "alma 2:17", "alma 56:25", "morm 1:10"]));
      expect(at("Jerusalem (Lamanite city)")).toEqual(["alma 21:1", "alma 21:2", "alma 21:4", "alma 24:1", "3-ne 9:7"]);
      expect(inBofm("Jerusalem")).toEqual(expect.arrayContaining(["1-ne 1:4", "alma 7:10", "alma 22:9", "3-ne 10:5", "3-ne 16:1"]));
      expect(at("Midian (land)")).toEqual(["alma 24:5"]);
      expect(at("Jordan (city)")).toEqual(["morm 5:3"]);
      expect(at("Ramah (hill)")).toEqual(["ether 15:11"]);
      expect(at("Ephraim (hill)")).toEqual(["ether 7:9"]);
      // What the Bible's own entries keep: "the slaughter of Midian at the rock of Oreb", "beyond Jordan".
      expect([inBofm("Sidon"), inBofm("Midian"), inBofm("Jordan"), inBofm("Ramah"), inBofm("Gilgal")]).toEqual([[], ["2-ne 20:26"], ["1-ne 10:9", "1-ne 17:32", "2-ne 19:1"], [], []]);
      for (const label of ["Sidon (river)", "Jerusalem (Lamanite city)", "Midian (land)", "Jordan (city)", "Ramah (hill)", "Ephraim (hill)"]) expect(entry(label, "bofm")?.[1], label).toBe("place");
    });

    it("tells apart a city, a commander and a valley named Gilgal", () => {
      expect(entry("Gilgal (city)", "bofm")?.[1]).toBe("place");
      expect(at("Gilgal (city)")).toEqual(["3-ne 9:6"]);
      expect(entry("Gilgal (commander)", "bofm")?.[1]).toBe("person"); // "had fallen with his ten thousand"
      expect(at("Gilgal (commander)")).toEqual(["morm 6:14"]);
      expect(at("Gilgal (valley)")).toEqual(["ether 13:27", "ether 13:29", "ether 13:30"]);
    });

    it("tells the Amalekites who dissented from the Nephites from the Bible's", () => {
      expect(entry("Amalekites (Nephite dissenters)", "bofm")?.[1]).toBe("people");
      expect(at("Amalekites (Nephite dissenters)")).toHaveLength(15);
      expect(inBofm("Amalekites")).toEqual([]);
      expect(at("Amalekites", "all")).toContain("1-sam 15:6");
    });

    it("reads the waters of Noah as the flood, not a place", () => {
      expect(at("Noah", "all")).toEqual(expect.arrayContaining(["isa 54:9", "3-ne 22:9"]));
      expect(at("Noah (land)")).toEqual(["alma 16:3", "alma 49:12", "alma 49:13", "alma 49:14", "alma 49:15"]);
    });

    it("tells apart namesakes within the Book of Mormon", () => {
      expect(at("Zedekiah (disciple)")).toEqual(["3-ne 19:4"]);
      expect(inBofm("Zedekiah", "ot")).toEqual(["1-ne 1:4", "1-ne 5:12", "1-ne 5:13", "omni 1:15", "hel 6:10", "hel 8:21"]); // "king of Judah"
      expect(at("Samuel")).toEqual(expect.arrayContaining(["hel 13:2", "3-ne 23:9", "morm 2:10"])); // the Lamanite
      expect(inBofm("Samuel", "ot")).toEqual(["3-ne 20:24"]); // "all the prophets from Samuel", as in Acts 3:24
      expect(at("Samuel")).not.toContain("3-ne 20:24");
      expect(at("Amos (son of Nephi)")).toEqual(["4-ne 1:19", "4-ne 1:21"]);
      expect(at("Amos (son of Amos)")).toEqual(["4-ne 1:21", "4-ne 1:47"]);
    });
  });

  describe("with last names (Doctrine and Covenants, Pearl of Great Price)", () => {
    /** The verses of a name in these two volumes, as "dc 23:5". */
    const at = (label: string, volume?: string) =>
      nm.nodes
        .filter((n) => n[0] === label && (!volume || n[2] === volume))
        .flatMap((n) => n[3].filter((id) => ["dc", "pgp"].includes(corpus.books[corpus.verses[id].book].v)).map(ref));

    it("joins first and last names, initials and the forms of one name", () => {
      for (const label of ["Joseph Smith, Jun.", "Sidney Rigdon", "Oliver Cowdery", "Parley P. Pratt", "Martin Harris", "Hyrum Smith", "Emma Smith", "William E. McLellin", "Heber C. Kimball"])
        expect(find(label)?.[1], label).toBe("person");
      for (const part of ["Smith", "Rigdon", "Cowdery", "Pratt", "Harris", "Martin", "York", "Carolina"]) expect(find(part), part).toBeUndefined();
      expect(at("Newel K. Whitney")).toContain("dc 104:41"); // "N. K. Whitney"
      expect(at("William W. Phelps")).toContain("dc 82:11"); // "W. W. Phelps"
      expect(at("Charles Anthon")).toEqual(["js-h 1:64", "js-h 1:65"]); // "Professor Anthon"
      expect(at("Martin Harris")).toEqual(expect.arrayContaining(["dc 5:1", "js-h 1:61"])); // one entry for both volumes
      expect(find("New York")?.[1]).toBe("place");
      expect(at("New York")).toEqual(expect.arrayContaining(["dc 84:114", "js-h 1:3"]));
    });

    it("keeps Joseph Smith, Jun. and Joseph Smith, Sen. apart", () => {
      expect(at("Joseph Smith, Sen.")).toEqual(["dc 90:20", "dc 90:25", "dc 102:3", "dc 102:34", "dc 124:19", "js-h 1:3", "js-h 1:4"]);
      const junior = at("Joseph Smith, Jun.");
      expect(junior).toEqual(expect.arrayContaining(["dc 1:17", "dc 102:3", "dc 124:1", "dc 135:3"]));
      for (const v of ["dc 90:20", "dc 124:19", "js-h 1:4"]) expect(junior, v).not.toContain(v);
    });

    it("reads a first name on its own from its section", () => {
      expect(at("Joseph Smith, Jun.")).toEqual(expect.arrayContaining(["dc 5:9", "dc 124:79", "dc 132:1", "dc 135:4"]));
      expect(at("George Miller")).toContain("dc 124:22"); // with George A. Smith and George W. Harris named later
      expect(at("Sidney Rigdon")).toContain("dc 124:103"); // named in full at 124:126
      expect(at("Joseph", "ot")).toEqual(["dc 27:10", "dc 90:10", "dc 96:7", "dc 98:32", "dc 113:4", "dc 113:6"]);
    });

    it("leaves a name its section doesn't settle as an entry of its own", () => {
      // Section 23 speaks to a Joseph, then to Joseph Knight; sections 6 and 100 never give a last name.
      expect(at("Joseph", "dc")).toEqual(expect.arrayContaining(["dc 6:18", "dc 23:5", "dc 100:1"]));
      expect(at("Joseph Knight")).toEqual(["dc 23:6"]);
      expect(at("Edward", "dc")).toEqual(["dc 36:1"]);
      // William Law or William Marks?
      expect(at("William", "dc")).toEqual(["dc 55:1", "dc 124:87", "dc 124:88", "dc 124:102"]);
      expect(at("William Law")).toContain("dc 124:91");
      // The sister Lucy, not the mother.
      expect(at("Lucy", "pgp")).toEqual(["js-h 1:4"]);
      expect(at("Lucy Smith")).toEqual(["js-h 1:4", "js-h 1:7"]);
    });

    it("doesn't take the people the revelations speak to for Bible figures, or forefathers for them", () => {
      expect(at("David", "dc")).toEqual(["dc 14:11", "dc 30:1"]);
      expect(at("Peter", "dc")).toEqual(["dc 16:1", "dc 30:5"]);
      expect(at("Peter", "all")).toContain("dc 7:4");
      expect(at("Isaac", "all")).not.toContain("dc 124:79"); // Isaac Galland
      expect(at("Levi", "dc")).toContain("dc 124:39"); // "sons of Levi"
      expect(at("Jacob", "dc")).toContain("dc 52:2"); // "a remnant of Jacob", not Jacob Scott
      expect(at("John", "dc")).toContain("dc 135:7"); // not John Taylor
    });

    it("doesn't join words that only stand side by side", () => {
      for (const n of nm.nodes.filter((x) => x[2] === "dc" || x[2] === "pgp")) expect(n[0], n[0]).not.toMatch(/^(?:And|Behold|Prophet|Professor|Chaldeans|Nauvoo|Squire|The|Which|When) /);
      for (const label of ["Orson Hyde", "Samuel H. Smith"]) expect(at(label), label).toContain("dc 102:3"); // names in a list
      expect(at("Tubal Cain")).toEqual(["moses 5:46"]);
      expect(at("Cain")).not.toContain("moses 5:46");
    });

    it("links Lucy Smith to her father, not to King Solomon", () => {
      const links = nm.family.map(([c, p]) => `${nm.nodes[c][0]} < ${nm.nodes[p][0]}`);
      expect(links).toContain("Lucy Smith < Solomon Mack");
      expect(links.filter((l) => l.startsWith("Mack"))).toEqual([]);
    });
  });
});

describe("narrators", () => {
  it("finds the record keepers by name", () => {
    const nm = names(corpus);
    const people = new Set(nm.nodes.filter((n) => n[1] === "person").map((n) => n[0].replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "")));
    const list = narrators(corpus, people);
    const has = (book: string, name: string) => list.some((x) => corpus.books[x.book].b === book && x.name === name);
    expect(has("1-ne", "Nephi")).toBe(true);
    expect(has("morm", "Mormon")).toBe(true);
    expect(has("ether", "Moroni")).toBe(true);
    expect(list.some((x) => ["Woe", "Here", "Ah", "What"].includes(x.name))).toBe(false);
  });
});

describe("the simpler insights", () => {
  it("counts names for Deity, including the KJV's LORD", () => {
    const d = deity(corpus);
    const lord = d.names.findIndex((n) => n.id === "lord");
    expect(d.books[bookIndex("isa")].counts[lord]).toBeGreaterThan(300);
    const hoi = d.names.findIndex((n) => n.id === "holy-one-of-israel");
    expect(d.books[bookIndex("isa")].counts[hoi]).toBeGreaterThan(20);
  });
  it("finds the questions God asks", () => {
    const q = questions(corpus);
    expect(q.list.some(([id, text]) => ref(id) === "gen 3:9" && /Where art thou\?/.test(text))).toBe(true);
    expect(q.byBook.reduce((a: number, n: number) => a + n, 0)).toBe(q.total);
  });
  it("lists only words truly confined to one book", () => {
    const u = unique(corpus, isContentWord);
    const alma = u.books[bookIndex("alma")];
    expect(alma.only.length).toBeGreaterThan(0);
    for (const [w] of alma.only.slice(0, 10)) {
      const elsewhere = corpus.verses.some((v) => v.book !== bookIndex("alma") && v.tokens.includes(w));
      expect(elsewhere, w).toBe(false);
    }
  });
  it("scores themes per 10,000 words", () => {
    const t = themes(corpus);
    const war = t.themes.findIndex((x) => x.id === "war");
    expect(t.books[bookIndex("alma")].rates[war]).toBeGreaterThan(t.books[bookIndex("john")].rates[war]);
  });
});

describe("the second set", () => {
  it("fingerprints every book with sensible numbers", () => {
    const fp = fingerprints(corpus);
    expect(fp).toHaveLength(corpus.books.length);
    for (const f of fp) {
      expect(f.perVerse).toBeGreaterThan(5);
      expect(f.letters).toBeGreaterThan(3);
      expect(f.richness).toBeGreaterThan(10);
      expect(f.richness).toBeLessThanOrEqual(100);
    }
  });
  it("counts symbolic numbers", () => {
    const n = numbers(corpus);
    const count = (v: number) => n.find((x) => x.value === v)?.n ?? 0;
    expect(count(7)).toBeGreaterThan(300);
    expect(count(12)).toBeGreaterThan(150);
    expect(count(40)).toBeGreaterThan(50);
    expect(n.some((x) => x.value === 1)).toBe(false);
  });
  it("counts nature words by volume", () => {
    const d = nature(corpus);
    const animals = d.categories.find((c) => c.id === "animals")!;
    expect(animals.words.find(([w]) => w === "lamb")?.[1].ot).toBeGreaterThan(50);
  });
  it("counts nature words only in their nature sense: bear the animal, not “bear witness”", () => {
    const d = nature(corpus);
    const total = (cat: string, w: string) =>
      Object.values(d.categories.find((c) => c.id === cat)!.words.find(([x]) => x === w)?.[1] ?? {}).reduce((a, n) => a + n, 0);
    const refs = (w: string) => d.senses[w].verses.map(ref);
    // The animal: David's lion and bear, Isaiah's cow and bear; never "bear record" or "bear a son".
    expect(refs("bear")).toEqual(expect.arrayContaining(["1-sam 17:34", "isa 11:7", "2-ne 21:7"]));
    expect(total("animals", "bear")).toBeLessThan(20);
    expect(refs("bear")).not.toContain("lev 12:5");
    expect(d.categories.find((c) => c.id === "animals")!.words[0][0]).not.toBe("bear");
    // The metal ("sank as lead"), not "lead us not into temptation" nor "take the lead of meetings".
    expect(refs("lead")).toContain("ex 15:10");
    expect(refs("lead")).not.toContain("matt 6:13");
    expect(refs("lead")).not.toContain("dc 20:44");
    // A well of water, not "my well beloved"; a spring of water, not "spring up, O well".
    expect(refs("well")).toContain("john 4:11");
    expect(refs("well")).not.toContain("2-ne 15:1");
    expect(refs("spring")).toContain("isa 58:11");
    expect(refs("spring")).not.toContain("num 21:17");
    // Seed that is sown (Alma 32), not offspring ("thy seed shall be numbered").
    expect(refs("seed")).toContain("alma 32:28");
    expect(refs("seed")).not.toContain("gen 13:16");
    // Palm trees, not the palm of the hand; the bow's springs aren't water.
    expect(refs("palm")).not.toContain("john 18:22");
    expect(refs("springs")).not.toContain("1-ne 16:21");
  });
  it("finds the Ten Commandments", () => {
    const c = commandments(corpus);
    expect(c.list.some(([id, neg, text]) => ref(id) === "ex 20:13" && neg === 1 && /kill/i.test(text))).toBe(true);
  });
  it("counts formulas per book", () => {
    const f = formulas(corpus);
    const k = f.names.findIndex((n) => n.id === "came-to-pass");
    expect(f.books[bookIndex("alma")].counts[k]).toBeGreaterThan(300);
  });
  it("finds each book's own phrases", () => {
    const ph = phrases(corpus, isContentWord);
    expect(ph[bookIndex("ezek")].phrases.some(([p]) => p.includes("saith the lord god"))).toBe(true);
    expect(ph[bookIndex("matt")].phrases.some(([p]) => p.includes("kingdom of heaven"))).toBe(true);
  });
  it("finds words the Bible never uses, without spelling variants", () => {
    const nw = newWords(corpus, isContentWord);
    const words = nw.bofm.words.map(([w]: [string]) => w);
    expect(words).toContain("plan");
    for (const variant of ["show", "forever", "labor", "anything", "towards"]) expect(words).not.toContain(variant);
    expect(nw.bofm.names.map(([w]: [string]) => w)).toContain("nephi");
  });
});

describe("review regressions", () => {
  it("counts thousands (they end in 'nd' but aren't ordinals)", () => {
    const n = numbers(corpus);
    const count = (v: number) => n.find((x) => x.value === v)?.n ?? 0;
    expect(count(1000)).toBeGreaterThan(50);
    expect(count(2000)).toBeGreaterThan(10); // Alma's two thousand stripling warriors among them
    expect(count(144000)).toBeGreaterThan(0);
  });
  it("doesn't count God's 'son of man' address to Ezekiel as a name for Deity", () => {
    const d = deity(corpus);
    const k = d.names.findIndex((x) => x.id === "son-of-man");
    expect(d.books[bookIndex("ezek")].counts[k]).toBe(0);
    expect(d.books[bookIndex("matt")].counts[k]).toBeGreaterThan(20);
  });
});

describe("conversations", () => {
  it("finds who speaks and who speaks to whom", () => {
    const nm = names(corpus);
    const people = new Set(nm.nodes.filter((n) => n[1] === "person").map((n) => n[0].replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "")));
    const c = conversations(corpus, people);
    expect(c.speakers[0].name).toBe("The Lord");
    expect(c.speakers.some((s: { name: string; vol: string }) => s.name === "Alma" && s.vol === "bofm")).toBe(true);
    expect(c.pairs.some((p: { speaker: string; listener: string }) => p.speaker === "The Lord" && p.listener === "Moses")).toBe(true);
    expect(c.pairs.some((p: { speaker: string; listener: string }) => p.speaker === "Jesus" && p.listener === "the disciples")).toBe(true);
    for (const p of c.pairs) expect(p.speaker).not.toBe(p.listener);
  });
});

describe("money", () => {
  let d: ReturnType<typeof money>;
  beforeAll(() => {
    d = money(corpus);
  });
  const term = (t: string) => d.categories.flatMap((c) => c.terms).find((x) => x.term === t)!;
  const refs = (t: string) => term(t).verses.map(ref);
  it("finds the shekel only in the Old Testament", () => {
    expect(Object.keys(term("shekel").byVol)).toEqual(["ot"]);
    expect(term("shekel").byVol.ot).toBeGreaterThan(100);
  });
  it("finds the widow's two mites and the farthing they make", () => {
    expect(refs("mite")).toContain("mark 12:42");
    expect(refs("farthing")).toContain("mark 12:42");
    expect(d.equivalences.find((e) => e.id === "mites")!.verses.map(ref)).toEqual(["mark 12:42"]);
  });
  it("finds every Nephite measure in Alma 11, and the names they share only as names elsewhere", () => {
    for (const t of d.categories.find((c) => c.id === "nephite")!.terms) expect(refs(t.term).some((r) => r.startsWith("alma 11:"))).toBe(true);
    expect(refs("shiblon").every((r) => r.startsWith("alma 11:"))).toBe(true); // not Alma's son
    expect(refs("leah")).toEqual(["alma 11:17"]); // not Jacob's wife
    expect(refs("amnor")).not.toContain("alma 2:22");
    expect(refs("shum")).not.toContain("moses 7:5");
    expect(refs("senine")).toEqual(expect.arrayContaining(["alma 30:33", "3-ne 12:26"]));
    expect(refs("onti")).toContain("alma 11:22");
  });
  it("reads Alma 11's ladder as the text gives it", () => {
    const v = Object.fromEntries(d.alma11.map((u) => [u.unit, u.senines]));
    expect(v).toMatchObject({ senine: 1, senum: 1, seon: 2, shum: 4, amnor: 2, ezrom: 4, shiblon: 0.5, shiblum: 0.25, leah: 0.125, antion: 1.5 });
    expect(d.alma11.filter((u) => u.reading).map((u) => u.unit)).toEqual(["limnah", "onti"]);
  });
  it("does the text's own arithmetic: a talent of 3,000 shekels (Exodus 38), a maneh of 60 (Ezekiel 45)", () => {
    expect(d.equivalences.find((e) => e.id === "talent")!.result).toMatchObject({ men: 603550, shekelsOver: 1775, perTalent: 3000 });
    expect(d.equivalences.find((e) => e.id === "maneh")!.result?.total).toBe(60);
    expect(d.equivalences.find((e) => e.id === "gerahs")!.verses.map(ref)).toEqual(expect.arrayContaining(["ex 30:13", "ezek 45:12"]));
  });
  it("counts talents and pounds only as money or weights", () => {
    expect(refs("talent")).toContain("matt 25:15");
    expect(refs("talent")).not.toContain("dc 60:2");
    expect(refs("talent")).not.toContain("ether 12:35");
    expect(refs("pound")).toContain("luke 19:13");
    expect(refs("pound")).not.toContain("john 12:3");
    expect(refs("pound")).not.toContain("john 19:39");
  });
  it("finds the stories it points to", () => {
    const titles = d.stories.map((s) => s.title);
    expect(titles).toEqual(expect.arrayContaining(["The widow's two mites", "The tribute money", "Thirty pieces of silver", "The coin in the fish's mouth"]));
    expect(refs("pieces of silver")).toEqual(expect.arrayContaining(["matt 26:15", "zech 11:12"]));
  });
});
