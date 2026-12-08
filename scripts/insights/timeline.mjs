// The Book of Mormon dates itself. This finds every dated verse and puts it on one axis, years since
// Lehi left Jerusalem, using the text's own anchors:
//   3 Nephi 1:1  the ninety and first year (of the judges) ... six hundred years from the time that Lehi left Jerusalem
//   3 Nephi 2:6-8  six hundred and nine years since Lehi left Jerusalem = nine years from when the sign was given
// so a judges' year y is Lehi year 509 + y, and a year from the sign of Christ's coming is 600 + y.
import { NUMBER_WORDS, parseNumber } from "./corpus.mjs";

const N = String.raw`\b(${NUMBER_WORDS})`;
const ERA_OFFSET = { lehi: 0, judges: 509, christ: 600 };

export function timeline({ books, verses }) {
  const bofm = books.filter((b) => b.v === "bofm");
  const id = (book, ch, v) => {
    const b = books.find((x) => x.v === "bofm" && x.b === book);
    let first = b.first;
    for (let k = 0; k < ch - 1; k++) first += b.c[k];
    return first + v - 1;
  };
  // Where a bare "the fifth year" counts from: the judges from Mosiah 29 to 3 Nephi 2:7, then the sign.
  const judgesFrom = id("mosiah", 29, 1), christFrom = id("3-ne", 2, 8), end = id("moro", 10, 34);
  // From Jacob to Omni the record keepers count "N years had passed away" from Lehi's departure.
  const smallPlatesFrom = id("jacob", 1, 1), smallPlatesTo = id("omni", 1, 30);

  const rules = [
    // "N years had passed away since/from the time that Lehi (my father) left Jerusalem"
    { era: "lehi", re: new RegExp(`${N}\\s*years?(?:\\s+(?:had|have))?(?:\\s+passed\\s+away)?,?\\s+(?:since|from the time(?: that| when)?)\\s+(?:Lehi|my father|our father Lehi)\\s+(?:left|departed (?:out of|from))\\s+Jerusalem`, "gi") },
    // "N years had passed away from the coming of Christ / since the sign / since the coming of our Lord"
    { era: "christ", re: new RegExp(`${N}\\s*years?(?:\\s+(?:had|have))?(?:\\s+passed\\s+away)?,?\\s+(?:since|from)\\s+(?:the\\s+(?:(?:time\\s+(?:when|that)\\s+)?(?:the\\s+)?sign\\s+was\\s+given|coming of (?:Christ|our Lord(?: and Savior)?|Jesus Christ)|birth of Christ))`, "gi") },
    // "the Nth year of the reign of the judges"
    { era: "judges", re: new RegExp(`${N}\\s*year of the reign of the judges`, "gi") },
    // "N years had passed away" (Jacob to Omni: counted from Lehi)
    { era: "small-plates", re: new RegExp(`${N}\\s*years?\\s+(?:had|have)\\s+passed\\s+away`, "gi") },
    // bare "the Nth year" (not of a king's reign or someone's age)
    { era: "context", re: new RegExp(`\\bthe\\s+${N.replace(/^\\b/, "")}\\s*year\\b(?!\\s+of\\s+(?:his|my|her|the reign of (?:king|Mosiah|Zeniff|Noah|Limhi))|\\s+of\\s+(?:his|her|my)\\s+(?:age|life|reign))`, "gi") },
  ];

  const events = []; // [verse id, era, year in era, Lehi year, foretold (1) or narrated (0)]
  for (let vid = bofm[0].first; vid <= end; vid++) {
    const v = verses[vid];
    const seen = new Set();
    for (const { era, re } of rules) {
      for (const m of v.text.matchAll(re)) {
        const y = parseNumber(m[1].trim());
        if (!y) continue;
        let e = era;
        if (e === "small-plates") {
          if (vid < smallPlatesFrom || vid > smallPlatesTo || y < 100) continue;
          e = "lehi";
        }
        if (e === "context") {
          if (vid >= christFrom) e = "christ";
          else if (vid >= judgesFrom) e = "judges";
          else continue;
        }
        if ((e === "judges" && y > 100) || (e === "christ" && y > 430) || (e === "lehi" && y > 1100)) continue;
        const lehi = ERA_OFFSET[e] + y;
        const key = `${lehi}`;
        if (seen.has(key)) continue; // the same year said twice in a verse
        seen.add(key);
        // Prophecies of a year to come ("six hundred years from the time ... shall the Lord raise up a Messiah").
        const foretold = /\b(?:shall|would|will|should)\b/.test(v.text) && e === "lehi" && /\bsix hundred years\b/i.test(v.text) && vid < id("3-ne", 1, 1) ? 1 : 0;
        events.push([vid, e, y, lehi, foretold]);
      }
    }
  }
  return { anchors: ERA_OFFSET, events };
}
