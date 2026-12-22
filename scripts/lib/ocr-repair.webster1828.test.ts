/**
 * Tests for the Webster 1828 OCR cleanup (paragraph structure, sense restoration,
 * word repair). The entry regressions read the generated dictionary JSON, so run
 * `npm run dict:build` before `npx vitest run` — the tests check the shipped data,
 * not a fixture copy of it.
 *
 * The unit tests build a synthetic repairer with a small vocabulary so each rule
 * (and each must-not-fire guard) is exercised in isolation.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRepairer } from "./ocr-repair.mjs";
import { lemmaCandidates } from "./words.mjs";

const headwords = new Set([
  "connection", "affection", "quality", "different", "effect", "carthage", "heaven",
  "wiseman", "make", "human", "part", "from", "some", "friend", "all", "thy", "lost", "seest", "even",
  "tost", "take", "lake", "fall", "fell", "lock", "pope", "cotton", "wotton", "shah",
]);
const scripture = new Map<string, number>([
  ["dan", 5], ["from", 5000], ["some", 3000], ["all", 5000], ["thy", 500], ["thou", 800],
  ["make", 1000], ["human", 50], ["heaven", 100], ["lost", 30], ["take", 100], ["lake", 20], ["even", 100],
  ["fall", 60], ["fell", 50], ["different", 10],
]);
const names = new Set(["daniel", "james"]);
const ocrFreq = new Map<string, number>([
  ["connection", 100], ["con", 1], ["nection", 1], ["affection", 50], ["qualities", 40],
  ["quahties", 2], ["different", 300], ["diflerent", 13], ["effect", 140], ["eflect", 80],
  ["cartilage", 30], ["carthage", 5], ["heaven", 200], ["heavn", 12], ["wiseman", 30], ["even", 300], ["evn", 2],
  ["make", 500], ["human", 100], ["part", 200], ["from", 1000], ["some", 500], ["friend", 100],
  ["all", 1000], ["thy", 200], ["allthy", 1], ["lost", 310], ["tost", 12], ["take", 800],
  ["lake", 200], ["fall", 400], ["fell", 80], ["locke", 60], ["thou", 300], ["pope", 300],
  ["cotton", 40], ["wotton", 60],
]);
const capFreq = new Map<string, number>([
  ["Tliou", 8], ["Thou", 500], ["Locke", 50], ["Pope", 1600], ["Popi", 5], ["Cotton", 9],
  ["Wotton", 66], ["Dict", 5], ["Did", 25], ["Wiseman", 30],
]);

const { repair } = makeRepairer({ headwords, scripture, names, ocrFreq, capFreq, lemmas: lemmaCandidates });

describe("guardrails", () => {
  it("leaves bracketed etymology text untouched", () => {
    expect(repair("[Sax. hlaf, loaf, and ford, afford, to give; a hread-giver.] A master.")).toContain("hread-giver");
    expect(repair("[L. anxietas, from ango. See Anger.] Concern.")).toBe("[L. anxietas, from ango. See Anger.] Concern.");
  });
  it("leaves scripture citations untouched", () => {
    expect(repair("See Dan. iv. and John in.")).toBe("See Dan. iv. and John in.");
  });
  it("leaves a recurring authority untouched", () => {
    expect(repair("Locke.")).toBe("Locke.");
    expect(repair("Dict.")).toBe("Dict.");
  });
  it("does not join 'a part'", () => {
    expect(repair("a part of it")).toBe("a part of it");
  });
  it("keeps possessive and contraction apostrophes", () => {
    expect(repair("the lord's house")).toBe("the lord's house");
    expect(repair("don't do it")).toBe("don't do it");
    expect(repair("o'clock")).toBe("o'clock");
  });
});

describe("structure passes", () => {
  it("joins split words", () => {
    expect(repair("con nection")).toBe("connection");
  });
  it("repairs hyphen junk", () => {
    expect(repair("fi-om the")).toBe("from the");
  });
  it("drops glued punctuation", () => {
    expect(repair("some! qualities")).toBe("some qualities");
    expect(repair("a' friend")).toBe("a friend");
    expect(repair("see'st")).toBe("seest");
  });
  it("splits joined function words", () => {
    expect(repair("allthy")).toBe("all thy");
  });
});

describe("word-level repair", () => {
  it("fixes recurring misreadings through the capped classic path", () => {
    expect(repair("eflect")).toBe("effect");
    expect(repair("diflerent")).toBe("different");
  });
  it("does not let the cap fix recurring real words", () => {
    expect(repair("cartilage")).toBe("cartilage");
  });
  it("restores a dropped letter when the winner dominates", () => {
    expect(repair("evn")).toBe("even");
  });
  it("applies the h->li confusion", () => {
    expect(repair("quahties")).toBe("qualities");
  });
  it("applies word-initial ff->w only, restoring an authority's capital", () => {
    expect(repair("ffiseman")).toBe("Wiseman");
    expect(repair("affections")).toBe("affections");
  });
  it("applies the 7-confusions", () => {
    expect(repair("7nake")).toBe("make");
  });
  it("applies the iun->um confusion", () => {
    expect(repair("hiunan")).toBe("human");
  });
  it("fixes recurring capitalized misreadings", () => {
    expect(repair("Tliou")).toBe("Thou");
  });
});

describe("context fixes", () => {
  it("replaces a headword echo", () => {
    expect(repair("an isle tost in fog", "lost")).toBe("an isle lost in fog");
  });
  it("does not echo a common neighbour or an inflection", () => {
    expect(repair("a lake", "take")).toBe("a lake");
    expect(repair("he fell", "fall")).toBe("he fell");
  });
  it("restores thou shalt", () => {
    expect(repair("Thou shall love")).toBe("Thou shalt love");
    expect(repair("thou shall not steal")).toBe("thou shalt not steal");
  });
  it("restores a Shak. attribution in attribution position", () => {
    expect(repair("But now I was the lord Of this fair mansion. Shah", "lord")).toBe(
      "But now I was the lord Of this fair mansion. Shak.",
    );
    expect(repair("the Shah of Persia", "shah")).toBe("the Shah of Persia");
  });
  it("restores a lone attribution paragraph", () => {
    expect(repair("Popi.")).toBe("Pope.");
    expect(repair("Cotton.")).toBe("Cotton.");
  });
});

describe("words.mjs", () => {
  it("lemmaCandidates('constructor') does not throw", () => {
    expect(() => lemmaCandidates("constructor")).not.toThrow();
    expect(lemmaCandidates("constructor")).toContain("constructor");
  });
});

// Entry regressions on the generated dictionary (run dict:build first).
type Entry = { h: string; pos?: string; p: string[] };
const load = (file: string): Record<string, Entry[]> =>
  JSON.parse(readFileSync(new URL(`../../public/dictionary/${file}`, import.meta.url), "utf8"));
const lo = load("lo.json");
const bo = load("bo.json");
const mo = load("mo.json");
const textOf = (entries: Entry[]) => entries.flatMap((e) => e.p).join("\n");
const senseNumbers = (e: Entry) =>
  e.p.map((p) => p.match(/^(\d{1,2})\. /)?.[1]).filter(Boolean).map(Number);

describe("LOST", () => {
  const lost = lo.lost[0];
  it("numbers senses 2..8 in order, and adds no 1 where the book runs on from the bracket", () => {
    expect(lost.p[1]).toMatch(/^Mislaid or left/);
    expect(senseNumbers(lost)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });
  it("has no split or echoed garbles left", () => {
    const t = textOf(lo.lost);
    expect(t).not.toContain("squander ed");
    expect(t).not.toContain("tost");
    expect(t).not.toContain("des troyed");
    expect(t).toContain("Ruined; destroyed; wasted or squandered");
    expect(t).toContain("Bewildered; perplexed");
    expect(t).toContain("Alienated; insensible");
  });
});

describe("LORD", () => {
  const lord = lo.lord[0];
  it("keeps the etymology in one bracket paragraph with no fake sense", () => {
    expect(lord.p[0].startsWith("[")).toBe(true);
    expect(lord.p[0]).toContain("bread-giver");
    expect(lord.p.some((p) => p.startsWith("1. in Saxon"))).toBe(false);
  });
  it("runs senses 1..7, the Scripture sense last", () => {
    // Our OCR read 5, 6 and 7 as "»", "}." and "'.": renumbered from the senses around them.
    expect(senseNumbers(lord)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(lord.p.some((p) => p.startsWith("7. In Scripture, the Supreme Being"))).toBe(true);
  });
  it("reads Shak., not Shah", () => {
    const t = textOf([lord]);
    expect(t).not.toContain("Shah");
    expect(t).toContain("Shak.");
  });
});

describe("LOVE", () => {
  it("repairs the verb entry's garbles", () => {
    const t = textOf(lo.love);
    expect(t).toContain("qualities");
    expect(t).toContain("affection");
    expect(t).toContain("connection");
    expect(t).toContain("a friend");
    expect(t).not.toContain("quahties");
    expect(t).not.toContain("some!");
    expect(t).not.toContain("con nection");
    expect(t).not.toContain("a' friend");
    expect(t).not.toContain("allthy");
    expect(t).not.toContain("Tliou");
    expect(t).not.toContain("Thou shall");
  });
  it("restores the lone Pope attribution", () => {
    expect(lo.love[1].p).toContain("Pope.");
  });
});

describe("sense restoration guards", () => {
  it("does not invent a numeral without a confirming gap (BOOBY)", () => {
    const booby = bo.booby[0];
    expect(booby.p.some((p) => p.startsWith("2. I'ellow"))).toBe(false);
    expect(booby.p.some((p) => p.includes("a stupid fellow; a lubber"))).toBe(true);
  });
  it("does not number a quotation as a sense (MORTALITY)", () => {
    const mortality = mo.mortality[0];
    expect(mortality.p.some((p) => p.startsWith("3. Gladly"))).toBe(false);
    // printed unnumbered "Subjection to death…", then 2-5
    expect(senseNumbers(mortality)).toEqual([2, 3, 4, 5]);
  });
});

describe("review fixes", () => {
  it("keeps repairing a definition after a stray mid-text '['", () => {
    expect(repair("drawn to the [jicrijihery, and hence of some part")).toBe("drawn to the [jicrijihery, and hence of some part");
    expect(repair("the [jicrijihery, and quahties of it")).toContain("qualities");
    // An etymology paragraph that never closes stays protected.
    expect(repair("[Sax. quahties of the word")).toContain("quahties");
  });
  it("leaves pronunciation respellings alone", () => {
    const { repair: r } = makeRepairer({
      headwords: new Set(["uncap", "sport"]), scripture: new Map(), names: new Set(),
      ocrFreq: new Map([["uncap", 40], ["sport", 60]]), capFreq: new Map(), lemmas: lemmaCandidates,
    });
    expect(r("uncup'pled. Disjoined")).toBe("uncup'pled. Disjoined");
    expect(r("Discolored; spott.'d: dyed")).toBe("Discolored; spott.'d: dyed");
  });

  const load2 = (k: string) => load(`${k.replace(/-/g, "").slice(0, 2).padEnd(2, "_")}.json`)[k];
  it("takes definitions out of the folded etymology paragraph", () => {
    // The reader folds a first paragraph opening with "[" away as the etymology.
    for (const [key, def] of [
      ["abditive", "Having the power"],
      ["bursar", "A treasurer"],
      ["confraternity", "A brotherhood"],
      ["acinus", "In botany"],
      ["asquint", "To the corner"],
      ["mint", "A plant of the genus Mentha"],
    ] as const) {
      const entries = load2(key);
      const hit = entries.find((e) => e.p.some((p) => p.replace(/^1\. /, "").startsWith(def)));
      expect(hit, key).toBeTruthy();
      expect(hit!.p[0].startsWith("["), key).toBe(true);
      expect(hit!.p[0].endsWith("]"), key).toBe(true);
    }
  });
  it("does not split an etymology at a '[' that keeps going", () => {
    expect(load2("lord")[0].p[0]).toContain("in Saxon");
    expect(load2("embarrass").some((e) => e.p.some((p) => p.startsWith("In Spanish")))).toBe(false);
  });
  it("leaves no empty numeral paragraphs or numeral-only entries", () => {
    for (const k of ["hasting", "invisibility", "vermil"]) expect(load2(k)?.some((e) => e.p.every((p) => /^\d{1,2}\.$/.test(p))) ?? false, k).toBe(false);
  });
  it("repairs heljier to helper", () => {
    expect(textOf(load2("adjutor"))).toContain("A helper.");
  });
  it("recovers headwords whose C or G the OCR misread, and renames one the text confirms", () => {
    expect(load2("emplastic")?.[0].p.join(" ")).toContain("as emplastic applications");
    expect(load2("bosom")?.[0].p.join(" ")).toContain("Put thy hand in thy bosom.");
  });
});

describe("several misreadings in one word", () => {
  const vocab: [string, number][] = [
    ["appointed", 300], ["protected", 200], ["small", 2000], ["preparation", 150], ["established", 400],
    ["mountains", 300], ["heads", 300], ["hearts", 250], ["whose", 900], ["the", 90000], ["into", 3000],
    ["person", 900], ["applied", 400], ["practice", 300], ["plants", 200], ["goods", 100], ["of", 90000],
    ["a", 90000], ["an", 20000], ["word", 900], ["seems", 200], ["be", 9000], ["this", 8000], ["to", 90000],
    ["different", 800], ["officer", 200], ["preside", 50], ["not", 9000], ["in", 90000], ["party", 200],
    ["order", 500], ["flesh", 300], ["their", 5000], ["matter", 400], ["application", 100], ["emplastic", 3],
  ];
  const { repair: r } = makeRepairer({
    headwords: new Set([...vocab.map(([w]) => w), "skillet", "fuliginous", "emplastie"]),
    scripture: new Map([["the", 60000], ["small", 500], ["mountains", 200], ["heads", 100], ["hearts", 100],
      ["whose", 300], ["into", 900], ["of", 9000], ["a", 9000], ["be", 3000], ["this", 2000], ["to", 9000],
      ["appointed", 50], ["established", 60], ["flesh", 300], ["their", 2000], ["in", 9000], ["not", 3000]]),
    names: new Set(),
    ocrFreq: new Map([...vocab, ["diflerent", 39]]),
    capFreq: new Map([["Walton", 200], ["Mergus", 3]]),
    lemmas: lemmaCandidates,
  });
  it("fixes words with two or three misread letters", () => {
    expect(r("an officer appoiiiteil to preside")).toBe("an officer appointed to preside");
    expect(r("in a siiiall party")).toBe("in a small party");
    expect(r("the establislicd order")).toBe("the established order");
    expect(r("the moimtains")).toBe("the mountains");
  });
  it("leaves a near tie and real rare words alone", () => {
    expect(r("their heails")).toBe("their heails"); // heads or hearts
    expect(r("a skillet")).toBe("a skillet");
    expect(r("fuliginous matter")).toBe("fuliginous matter");
  });
  it("reads '])' and '|)' as p, keeping the space the mark took", () => {
    expect(r("a])erson")).toBe("a person");
    expect(r("ap])lied to")).toBe("applied to");
    expect(r("of])lants")).toBe("of plants");
  });
  it("repairs English inside an etymology bracket, not etymons", () => {
    expect(r("[This seems to be a diflerent word.]")).toBe("[This seems to be a different word.]");
    expect(r("[Sax. diflerent, a word.]")).toBe("[Sax. diflerent, a word.]");
  });
  it("repairs a misreading with a glued apostrophe", () => {
    expect(r("a difl'erent word")).toBe("a different word");
    expect(r("ff'alton.")).toBe("Walton.");
  });
  it("does not echo text toward a headword the OCR damaged", () => {
    expect(r("an emplastic application", "emplastie")).toBe("an emplastic application");
  });
});

describe("recurring capitalized misreadings", () => {
  const { repair: r } = makeRepairer({
    headwords: new Set(["the", "this", "slight"]),
    scripture: new Map([["the", 60000], ["this", 5000]]),
    names: new Set(),
    ocrFreq: new Map([["the", 90000], ["this", 8000], ["tlic", 40], ["slight", 50]]),
    capFreq: new Map([["Tlie", 458], ["Tlic", 32], ["Sliak", 146], ["Shak", 4000], ["Locke", 300], ["Slight", 21], ["Sliuk", 25], ["Shuk", 30]]),
    lemmas: lemmaCandidates,
  });
  it("fixes Tlie, Tlic and Sliak despite their frequency", () => {
    expect(r("Tlie whiles she lordeth. Tlic net. Sliak.")).toBe("The whiles she lordeth. The net. Shak.");
  });
  it("leaves authorities, real words and junk targets alone", () => {
    expect(r("Locke. Slight. Sliuk.")).toBe("Locke. Slight. Sliuk.");
  });
});

// The money words of the Money insight (review of Dec 10, 2026).
describe("FARTHING, MITE, PENNY, SYNAGOGUE", () => {
  const fa = load("fa.json"), mi = load("mi.json"), pe = load("pe.json"), sy = load("sy.json");
  it("finds FARTHING, whose first letter the scan set apart ('F  ARTHING')", () => {
    expect(fa.farthing?.[0].p[1]).toMatch(/^1\. The fourth of a penny/);
    expect(fa.farthingsworth).toBeDefined();
    expect(fa.farthingswortii).toBeUndefined();
  });
  it("reads the printed words, not the scan's misreadings", () => {
    const t = [mi.mite, pe.penny, sy.synagogue, fa.farthing].map(textOf).join("\n");
    expect(t).toContain("a small piece of money");
    expect(t).toContain("pence the amount of pennies in value");
    expect(t).toContain("twelve of which are equal to a shilling");
    expect(t).toContain("Be sure to turn the penny.");
    expect(t).toContain("religious worship of the Jews");
    for (const bad of ["niece", "vahie", "e(|ual", "Ihe pamy", "the.Tews", "Ci/c.", "Acarns", "Arhuthnot", "difierent"]) expect(t).not.toContain(bad);
    expect(senseNumbers(mi.mite[0])).toEqual([1, 2, 3, 4]);
  });
});

// Recurring misreadings of fixed printed text (mapping of Dec 20, 2026).
describe("fixed printed text", () => {
  it("restores authority and citation abbreviations", () => {
    expect(repair("Cyc. Encye.")).toBe("Cyc. Encyc.");
    expect(repair("Of sand. Encyce. Eneye. Cye.")).toBe("Of sand. Encyc. Encyc. Cyc.");
    expect(repair("Light; inconstant. Proy. xii.")).toBe("Light; inconstant. Prov. xii.");
    expect(repair("mentioned Rey. xvi.")).toBe("mentioned Rev. xvi.");
    expect(repair("A part of worship. Ibm.")).toBe("A part of worship. Ibid.");
  });
  it("leaves Isaiah, a misread Gen., and Spanish rey alone", () => {
    expect(repair("Cry aloud. Isa. lviii.")).toBe("Cry aloud. Isa. lviii.");
    expect(repair("in the firmament. Ibm. i. 14.")).toBe("in the firmament. Ibm. i. 14.");
    expect(repair("[Sp. rey, a king.] A king.")).toBe("[Sp. rey, a king.] A king.");
  });
  it("restores Webster's bracket notes", () => {
    expect(repair("Together. [.Vot in use.]")).toBe("Together. [Not in use.]");
    expect(repair("To abjure. [Vol used.] Kames.")).toBe("To abjure. [Not used.] Kames.");
    expect(repair("To differ. [ot in use.]")).toBe("To differ. [Not in use.]");
    expect(repair("Contention. [Lattle used.]")).toBe("Contention. [Little used.]");
    expect(repair("Abdication. ([Luattle used.]")).toBe("Abdication. [Little used.]");
    expect(repair("Rash. [Rarely used.] [Not now used.] [Little used.]")).toBe("Rash. [Rarely used.] [Not now used.] [Little used.]");
    expect(repair("[F'r. valable; from value.] Precious.")).toBe("[Fr. valable; from value.] Precious.");
  });
  it("reads 'from', but not a Welsh or Dutch etymon", () => {
    expect(repair("[L. victum, trom vivo, to live.] A being.")).toContain("from vivo");
    expect(repair("freed fron foul air")).toBe("freed from foul air");
    expect(repair("[W. trom, heavy.] Dull.")).toBe("[W. trom, heavy.] Dull.");
  });
  it("splits short words run together, guarding etymons in brackets", () => {
    expect(repair("Ina general sense, youth. Itis ofa kind witha shade.")).toBe("In a general sense, youth. It is of a kind with a shade.");
    expect(repair("Asmall vessel, as the house.")).toBe("A small vessel, as the house.");
    expect(repair("Apiece.")).toBe("Apiece.");
    expect(repair("[Sax. is, isa; G. eis.] Water frozen.")).toBe("[Sax. is, isa; G. eis.] Water frozen.");
    expect(repair("[In this sense, itis usually intransitive.]")).toBe("[In this sense, it is usually intransitive.]");
  });
  it("rejoins -tion split off at a line break", () => {
    expect(repair("in the connec tion, or with action")).toBe("in the connection, or with action");
    expect(repair("a decision. tion of it")).toBe("a decision. tion of it");
  });
});

// The examples of the Dec 20, 2026 mapping, as shipped.
describe("fixed printed text in the shipped entries", () => {
  it("reads the printed abbreviations, notes and short words", () => {
    const t = (f: string, k: string) => textOf(load(`${f}.json`)[k] ?? []);
    expect(t("yo", "youth")).toContain("In a general sense");
    expect(t("ye", "year")).toContain("Cyc. Encyc.");
    expect(t("yi", "yiere")).toContain("[Not in use.]");
    expect(t("wr", "wrangle")).toContain("[Little used.]");
    expect(t("wi", "wight")).toContain("from vivo");
    expect(t("va", "valuable")).toContain("[Fr. valable");
    expect(t("wa", "wages")).toContain("that which is given");
    expect(t("ic", "ice")).toContain("Sax. is, isa;");
  });
});

// LORD, LOVE, GRACE, WRIST: hand fixes checked against the scan (Dec 20, 2026).
describe("LORD, LOVE, GRACE, WRIST", () => {
  it("read as the page prints them", () => {
    const lo = load("lo.json"), gr = load("gr.json"), wr = load("wr.json");
    const t = [lo.lord, lo.love, gr.grace, wr.wrist].map((e) => textOf(e ?? [])).join("\n");
    for (const good of [
      "lord chamberlain", "The whiles she lordeth", "sometimes by it,", "translation of Jehovah", "Ps. cx. Col. iii.",
      "God is love. 1 John iv.", "The lover and the love of human kind.", "good will for. John iii.", "favors received.",
      "as a liberal disposition", "when an offer is made", "Eph. iii. 8.", "Rom. v. 2.", "a twist or junction.]",
    ]) expect(t).toContain(good);
    for (const bad of ["lora", "Jordeth", "Godis", "Jove of human", "asa liberal", "nade", "Rom. vy.", "Jenovan", "june: tion"]) expect(t).not.toContain(bad);
    // The page itself prints "Free of love" (for "Tree"): kept as printed.
    expect(t).toContain("Free of love, a plant of the genus Cercis.");
  });
});
