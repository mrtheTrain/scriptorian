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
    [/make a farthing\S*\s*[;,] ?nine\s?\S*arthings a Cornish acre ?; and fo\S* Cornish acres/, "make a farthing-land; nine farthings a Cornish acre; and four Cornish acres"],
  ],
  farthingsworth: [["Arbuihnot.", "Arbuthnot."]],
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
