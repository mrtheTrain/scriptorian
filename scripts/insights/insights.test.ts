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
    for (const n of nm.nodes.slice(0, 200)) expect([...n[3]].sort((a, b) => a - b)).toEqual(n[3]);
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
