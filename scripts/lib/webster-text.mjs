// Webster 1828 only: fixed parts of an entry that the OCR garbles in recurring ways, put back as
// the printed page has them (or, where a garble can't be read, the reading the entry must have).
// Easton and the hymns share ocr-repair.mjs but not this: hymn lines end in commas, for one.

// Parts of speech the OCR misread so badly that the headword parser took them for text
// ("nxn." for the italic "n.", "». t." for "v. t."), checked against the entries they open.
const POS_GARBLES = [
  [/^(?:»\.\s*t\.|v,\s*t\.|I',\s*t\.|»v\.\s*t\.|vt\.)(?=\s|$)/, "v. t."],
  [/^(?:»\.\s*[i7]\.|I',\s*i\.|v,\s*[i7z]\.)(?=\s|$)/, "v. i."],
  [/^(?:»|mn|bn|nz|nxn|na|an|nm|»i|\?i|\)!|x»|n»|11|II|zx|rn|xz|nu|nr|M|-n|nN|w|z|JI)\.(?=\s|$)/, "n."],
  [/^(?:a,|ba\.|@\.|'a\.|«@\.)(?=\s|$)/, "a."],
  [/^(?:;\)pr|pr|ppv)\.(?=\s|$)/, "ppr."],
  [/^p;\)\.(?=\s|$)/, "pp."],
  [/^v\.\s*[7z]\.(?=\s|$)/, "v. i."],
  [/^v\.\s*¢\.(?=\s|$)/, "v. t."],
];
const POS_START = /^(n\.\s*pl\.|a\.\s*or\s*n\.|n\.|a\.|v\.\s*t\.|v\.\s*i\.|v\.|pp\.|ppr\.|adv\.|prep\.|conj\.|interj\.|pret\.|pron\.)(?=\s|$)/;

/**
 * The part of speech of an entry the parser found none for, read off the start of its first line
 * (", n. [L…" or "nxn. That which…"), and the line without it; null when there is none.
 */
export function recoverPos(line) {
  if (!line) return null;
  let rest = line.replace(/^,\s*/, "");
  for (const [re, pos] of POS_GARBLES) {
    const m = rest.match(re);
    if (m) return { pos, rest: rest.slice(m[0].length).trim() };
  }
  const m = rest.match(POS_START);
  if (m && rest !== line) return { pos: m[1].replace(/\.\s*(?=\S)/g, ". "), rest: rest.slice(m[0].length).trim() };
  return null;
}

// Authorities' surnames and other words that may end a paragraph; "Hence," ends one on purpose
// (the next paragraph carries on from it), as do these.
const CARRY_ON = new Set(["Hence", "Thus", "Also", "Therefore", "Again", "But", "And", "Or", "As", "So", "Then"]);

/**
 * The fixed text of an entry's paragraphs: the "s as z." pronunciation note ("sasz.", "s asz."),
 * stress marks read as "/" in the respelling ("bu/ty." → "bu'ty."), "Encyc." and "Shak." misread,
 * doubled periods, and a citation's closing period read as a comma at a paragraph's end.
 */
export function websterParagraphs(paras, note = () => {}) {
  return paras.map((p, i) => {
    let out = p;
    const sub = (re, fn) => {
      out = out.replace(re, (...a) => {
        const to = typeof fn === "string" ? fn : fn(...a);
        if (to !== a[0]) note(a[0], to);
        return to;
      });
    };
    if (i === 0) {
      // Webster prints "s as z." after the part of speech of words whose s is spoken z (ABU'SE).
      // Junk the OCR left before it (a garbled part of speech, "7.", "[") goes with the misreading.
      // An etymology bracket the OCR opened before the note ("[s as z. (Fr. divers;…]") moves after
      // it, so the reader still folds the etymology away; a "(" or "{" read for its "[" goes.
      sub(/^([[('"]?)\s*(?:[^\s[]{1,3}\.\s?)?s\.? ?a ?s ?z(?:[.,]+|(?=[\s[{(]|$))\s*([[{(]{0,2})/, (m, lead, next) => {
        const bracket = lead === "[" || next.includes("[") || (next && /\]/.test(out));
        const to = bracket ? "s as z. [" : next ? `s as z. ${next}` : "s as z. ";
        return m.replace(/\s+$/, " ") === to || m === to.trimEnd() ? m : to;
      });
      out = out.replace(/^s as z\. {2,}/, "s as z. ").replace(/^s as z\. $/, "s as z.");
      // A respelling with its stress mark read as "/": "biz/ness.", "loos/ness." (after "s as z.").
      sub(/^((?:s as z\. )?)([a-z]{1,8})\/([a-z]{1,10})(?=[.,;]?(?:\s|$))/, (m, pre, a, b) => `${pre}${a}'${b}`);
    }
    // A paragraph ends in a period: "Dryden," / "Encyc," / "Encyc. Smith," at the very end.
    // Only a name standing alone after a sentence, as citations do ("…the Prophets," runs on).
    sub(/(?<=(?:^|[.!?\]'")]\s+)([A-Z][a-z]+\.?))\s*,$/, (m, w) => (CARRY_ON.has(w.replace(/\.$/, "")) ? m : w.endsWith(".") ? "" : "."));
    sub(/\bEn(?:c[iy]?[/ijt]{1,2}|a[/j]|cy[re])c?\.+(?=[\s\]|),;:]|$)|\bEncyc\.{2,}/g, (m) => (/^Encyc?\.$/.test(m) ? m : "Encyc."));
    // "Shak" with its period lost before a new sentence, a note, or the paragraph's end.
    sub(/\bShak[,:]?(?=\s+[[A-Z(]|\s*$)/g, "Shak.");
    // Doubled periods after a word ("Dryden..", "Shak..", "Encyc..").
    sub(/(?<=[A-Za-z\]])\.\.(?!\.)/g, ".");
    return out;
  });
}
