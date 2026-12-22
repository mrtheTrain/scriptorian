/**
 * Hand corrections to Webster's 1828 entries the automatic OCR repair can't make: the misread
 * is itself a real word ("niece" for piece), the letters are too far gone ("vahie", "e(|ual"),
 * or the Greek was read as Latin letters. Each fix restores what the printed page says; never
 * use this table to change or modernize Webster's wording.
 *
 * key → [find, replace] pairs, applied to the entry's paragraphs after the automatic repair.
 * The build fails if a `find` no longer occurs and the entry doesn't already read as the fix would
 * make it, so a fix never silently goes stale.
 */
export const DICT_FIXES = {
  mite: [
    ["Fr. mile;", "Fr. mite;"],
    ["genus Acarns", "genus Acarus"],
    ["a small niece of money", "a small piece of money"],
    [/^8\. Any thing proverbially/, "3. Any thing proverbially"],
    [/^Arhuthnot\.$/, "Arbuthnot."],
  ],
  penny: [
    [/^phi\. /, "plu. "],
    ["in vahie.", "in value."],
    ["Dun. penge", "Dan. penge"],
    ["e(|ual", "equal"],
    ["turn Ihe pamy.", "turn the penny."],
  ],
  synagogue: [
    [/Gr[,.]\s*[^\s;]+\s*;?\s*[^\s,]+\s*,\s*together, and [^\s,]+, to drive/, "Gr. συναγωγη; συν, together, and αγω, to drive"],
    [/of the ?\.[JT]ews/, "of the Jews"],
    [/^Ci\/c\.$/, "Cyc."],
  ],
  farthing: [
    ["The fouiih of a penny", "The fourth of a penny"],
    ["is of difierent value", "is of different value"],
    [/\[[^\]\)]{0,12}used\.[\])]/, "[Not now used.]"],
    // the page reads "farthing-land" (checked against the scan)
    [/make a farthing\S*\s*[;,] ?nine\s?\S*arthings a Cornish acre ?; and \S+ Cornish acres/, "make a farthing-land; nine farthings a Cornish acre; and four Cornish acres"],
  ],
  // the page's other two readings both have "lost money; lost time"
  lost: [["as los money; dost time", "as lost money; lost time"]],
  farthingsworth: [["Arbuihnot.", "Arbuthnot."]],
  // LORD, LOVE, GRACE, WRIST: the review of Dec 20, 2026, each checked against the scan
  // (vol. 2 n77, n83, n944; vol. 1 n849).
  lord: [
    ["is in hike manner written hlefdeg; and deg can", "is in like manner written hlæfdæg; and dæg can"],
    ["Archbishops and_ bishops", "Archbishops and bishops"],
    ["lord advocate, lora chamberlain", "lord advocate, lord chamberlain"],
    ["translation of Jenovan,", "translation of Jehovah,"],
    ["applied to Christ, Ps. ex. Col. in. and to the Holy Spirit, 2 Thess. in.", "applied to Christ, Ps. cx. Col. iii. and to the Holy Spirit, 2 Thess. iii."],
    ["to kings, Gen. x. 2 Sam. xix.", "to kings, Gen. xl. 2 Sam. xix."],
    [/^'To domineer/, "To domineer"],
    ["and sometimes by 7, in the manner", "and sometimes by it, in the manner"],
    ["The whiles she Jordeth", "The whiles she lordeth"],
    ["licentious bliss. Spenser I see them", "licentious bliss. Spenser. I see them"],
    ["London streets. Shak They lorded", "London streets. Shak. They lorded"],
    [/serve\. Milton,$/, "serve. Milton."],
  ],
  love: [
    ["[Sax. luyfian, luvian; D. lieven: G, lieben;", "[Sax. lufian, luvian; D. lieven: G. lieben;"],
    ["See Lief The sense", "See Lief. The sense"],
    ["whether animal on intellectual", "whether animal or intellectual"],
    ["happiness to in. telligent beings", "happiness to intelligent beings"],
    ["the chris: tian loves God", "the christian loves God"],
    ["the love of gratitude for favor; received.", "the love of gratitude for favors received."],
    ["good will for. John in.", "good will for. John iii."],
    ["in some cases _ instinctive", "in some cases instinctive"],
    [/^Godis love\. 1 John iv\.$/, "God is love. 1 John iv."],
    ["The lover and the Jove of human kind.", "The lover and the love of human kind."],
  ],
  grace: [
    ["and ready. 'The primary sense of gratus", "and ready. The primary sense of gratus"],
    [/receive from him And if by grace, then it is no more of works Rom\. xi\./, "receive from him. And if by grace, then it is no more of works. Rom. xi."],
    ["Where sin abounded,,grace did much more abound. Rom. vy.", "Where sin abounded, grace did much more abound. Rom. v."],
    [/^5\. A state of reconciliation to God\. Rom\. Wii ee$/, "5. A state of reconciliation to God. Rom. v. 2."],
    ["disposition, asa liberal disposition", "disposition, as a liberal disposition"],
    ["the qualifications of an apostle. Eph. in. 8.", "the qualifications of an apostle. Eph. iii. 8."],
    ["grace of plants. [.Vot used,] Shak.", "grace of plants. [Not used.] Shak."],
    ["when an offer is nade to sinners", "when an offer is made to sinners"],
    ["to make paymentin.", "to make payment in."],
    ["Great Jove and Phebus graced", "Great Jove and Phœbus graced"],
    ["his noble line. Pope. | And hail", "his noble line. Pope. And hail"],
    [/^3\. 'To favor;/, "3. To favor;"],
  ],
  wrist: [
    ["allied probably tc wrest and wrestle; that is, a twist or june: tion.]", "allied probably to wrest and wrestle; that is, a twist or junction.]"],
    ["the hand ts united te the arm", "the hand is united to the arm"],
    ["is that of thie cavalier's left hand. Cyc", "is that of the cavalier's left hand. Cyc."],
  ],
};

/** Applies the fixes for `key` to its paragraphs; returns the finds that matched nothing. */
export function applyDictFixes(key, paras) {
  const fixes = DICT_FIXES[key];
  if (!fixes) return { paras, stale: [] };
  const stale = [];
  let out = paras;
  for (const [find, to] of fixes) {
    let hit = false;
    out = out.map((p) => {
      const next = typeof find === "string" ? p.split(find).join(to) : p.replace(find, to);
      if (next !== p) hit = true;
      return next;
    });
    // A find that matched nothing is stale only if the text doesn't already read as the fix would
    // make it (our own OCR of the pages often gets right what the Archive's misread).
    if (!hit && !out.some((p) => p.includes(to))) stale.push(String(find));
  }
  return { paras: out, stale };
}
