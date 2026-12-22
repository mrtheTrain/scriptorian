// People, places and peoples, found in the text itself (no copied dictionary): capitalized words in
// the middle of sentences that are rarely written in lowercase. Each name is sorted into a person,
// a place or a people from the words around it ("land of X" vs "X said", "-ites"). Names that
// several people share are kept apart by volume, and the best-known Book of Mormon namesakes by
// where they appear (SPLITS). Family links come from "X the son of Y" and "Y begat X". The people of the
// Doctrine and Covenants and the Pearl of Great Price have surnames: fullnames.mjs joins theirs.
import { FULL_NAME_VOLUMES, fullNames } from "./fullnames.mjs";

/** Capitalized words that aren't names of people, places or peoples. */
const NOT_NAMES = new Set(
  ("God Lord LORD GOD I O Amen Selah Hallelujah Alleluia Spirit Ghost Holy Father Son Lamb Almighty Christ Redeemer Messiah Savior Saviour " +
    "Creator Highest Most High Mighty One Sabbath Passover Pentecost Urim Thummim Liahona Bible Book Church Priesthood Aaronic Apostles Apostle " +
    "Twelve Seventy Seventies Bishop Bishops Elder Elders Prophet Prophets King Queen Gospel Comforter Kingdom Heaven Heavens Presidency President " +
    "Counselor Counselors Deacon Deacons Teacher Teachers Priest Priests Patriarch Evangelist Order Mediator Advocate Only Begotten Eternal " +
    "Endless Man Son's Jehovah JEHOVAH Saints Lamanitish Nephitish Testament Revelation Section Words Mormon's Hosts HOSTS Sanctuary Shepherd " +
    "Wonderful Counsellor Prince Peace Everlasting Light Word Truth Bridegroom Rock Stone Branch Rabbi Rabboni Master Tetrarch Governor Caesar's " +
    "Mammon Beelzebub Nicolaitanes Abba Ammonihahites Messias Christ's Jesus' Gods Monday Sunday Saturday January February March April May June " +
    "Jun Sen July August September October November December Paradise Hades Hell Tartarus Zenock Cherubim Seraphims Seraphim Chief Justice Judge Judges Second Coming Day " +
    "Latter-day Mr St States Professor Levitical Methodist Methodists Presbyterian Baptist Apocrypha Hosanna Sabaoth").split(/\s+/),
);

/** Names that refer to the same person wherever they appear. */
const SAME_EVERYWHERE = new Set(
  "Adam Eve Seth Enos Cain Abel Enoch Methuselah Noah Shem Ham Japheth Abraham Abram Sarah Isaac Rebekah Moses Aaron Miriam Joshua Elijah Elias Isaiah Esaias Jeremiah Malachi Melchizedek Melchisedec Jesus Peter Satan Lucifer Michael Gabriel David Solomon Pharaoh Zenos Zenock Neum Ezias".split(" "),
);

/**
 * Book of Mormon namesakes, told apart by where the name appears: [name, label, from, to] with
 * from/to as "book chapter" (inclusive). The first matching range wins; elsewhere the name keeps its
 * general node. Places named after people ("land of Nephi") are separated first by context.
 */
const SPLITS = [
  ["Nephi", "Nephi (son of Lehi)", "1-ne 1", "w-of-m 1"],
  ["Nephi", "Nephi (son of Helaman)", "hel 3", "3-ne 1"],
  ["Nephi", "Nephi (disciple)", "3-ne 2", "3-ne 30"],
  ["Nephi", "Nephi (son of Nephi)", "4-ne 1", "4-ne 1"],
  ["Alma", "Alma the Elder", "mosiah 17", "mosiah 26"],
  ["Alma", "Alma the Younger", "mosiah 27", "alma 63"],
  ["Helaman", "Helaman (son of Alma)", "alma 31", "alma 62"],
  ["Helaman", "Helaman (son of Helaman)", "alma 63", "hel 3"],
  ["Moroni", "Captain Moroni", "alma 43", "hel 1"],
  ["Moroni", "Moroni (son of Mormon)", "morm 6", "moro 10"],
  ["Mosiah", "Mosiah (father of Benjamin)", "omni 1", "w-of-m 1"],
  ["Mosiah", "King Mosiah (son of Benjamin)", "mosiah 1", "alma 63"],
  ["Lehi", "Lehi (commander)", "alma 43", "alma 53"],
  ["Lehi", "Lehi (son of Helaman)", "hel 3", "hel 16"],
  ["Lehi", "Lehi (father of Nephi)", "1-ne 1", "moro 10"],
  ["Ammon", "Ammon (explorer)", "mosiah 7", "mosiah 22"],
  ["Ammon", "Ammon (son of Mosiah)", "mosiah 27", "alma 63"],
  ["Benjamin", "King Benjamin", "w-of-m 1", "moro 10"],
  ["Jacob", "Jacob (brother of Nephi)", "1-ne 18", "enos 1"],
  ["Joseph", "Joseph (brother of Nephi)", "2-ne 5", "jacob 1"],
];

const PLACE_BEFORE = /\b(?:land|lands|city|cities|borders|wilderness|valley|waters|river|hill|mount|mountain|sea|plains?|plain|country|coasts?|region|wall|gate|tower|tribe|daughters?|inhabitants|kings?|province|cave|fortress|place|regions|quarters) of $/i;
const PEOPLE_ENDING = /(?:ites|ians|ines|ims)$/;

/** Whether a mention at `before` (text just before the name) uses the name as a place. */
const isPlaceContext = (before) => PLACE_BEFORE.test(before.slice(-40));

export function names({ books, verses }) {
  const volOf = (bi) => books[bi].v;
  // --- 1. Find candidates and their contexts ---
  const stats = new Map(); // name -> { cap, low, person, place, byVol: Map }
  const low = new Map();
  for (const v of verses) for (const w of v.text.matchAll(/\b[a-z][a-z]+\b/g)) low.set(w[0], (low.get(w[0]) ?? 0) + 1);
  const mentions = []; // { name, verse, index, place: bool }
  for (const v of verses) {
    for (const m of v.text.matchAll(/\b([A-Z][a-z]+(?:-[A-Za-z][a-z]+)*)\b/g)) {
      const name = m[1];
      if (NOT_NAMES.has(name)) continue;
      const before = v.text.slice(0, m.index);
      const sentenceStart = /(?:^|[.?!:;]["'’”]?\s*|\(\s*)$/.test(before);
      let s = stats.get(name);
      if (!s) stats.set(name, (s = { cap: 0, start: 0, person: 0, place: 0 }));
      if (sentenceStart) s.start++;
      else s.cap++;
      const after = v.text.slice(m.index + name.length, m.index + name.length + 30);
      const b40 = before.slice(-40);
      if (isPlaceContext(before)) s.place += 2;
      else if (/\b(?:in|at|from|into|toward|towards|out of) $/i.test(b40)) s.place++;
      if (/\b(?:son|sons|daughter|wife|brother|father|mother|servant|house|seed|children|descendant|king|prophet|priest) of $/i.test(b40) && !isPlaceContext(before)) s.person++;
      if (/^,? (?:the son|his son|his brother|his father|his wife|said|spake|answered|saith|begat|was|went|came|did|had|sent|took|lived|died|knew|wrote|prayed|cried)\b/.test(after)) s.person += 2;
      if (/\b(?:said|begat|king|prophet|unto|saw|called|named) $/i.test(b40)) s.person++;
      mentions.push({ name, verse: v.id, index: m.index, place: isPlaceContext(before) });
    }
  }

  // A name is a candidate when it appears mid-sentence and is rarely a lowercase word.
  const kindOf = new Map();
  for (const [name, s] of stats) {
    const lower = low.get(name.toLowerCase()) ?? 0;
    if (s.cap < 2 || lower > s.cap * 0.25) continue;
    const people = PEOPLE_ENDING.test(name) || ["Jews", "Gentiles", "Hebrews", "Israel", "Greeks", "Romans", "Egyptians"].includes(name);
    kindOf.set(name, people ? "people" : s.place > s.person * 1.5 ? "place" : "person");
  }

  // Counted over single words above, so joining full names leaves every other volume's names as they were.
  const full = fullNames(
    { books, verses },
    {
      isGiven: (w) => !NOT_NAMES.has(w) && (kindOf.get(w) ?? "person") === "person" && (low.get(w.toLowerCase()) ?? 0) <= ((stats.get(w)?.cap ?? 0) + (stats.get(w)?.start ?? 0)) * 0.25,
      isSurname: (w) => !NOT_NAMES.has(w),
    },
  );

  // --- 2. Resolve each mention to a node ---
  const at = (spec) => {
    const [book, ch] = spec.split(" ");
    const b = books.find((x) => x.v === "bofm" && x.b === book);
    let first = b.first;
    for (let k = 0; k < Number(ch) - 1; k++) first += b.c[k];
    return { first, last: first + b.c[Number(ch) - 1] - 1 };
  };
  const splits = SPLITS.map(([name, label, from, to]) => ({ name, label, from: at(from).first, to: at(to).last }));

  const nodes = new Map(); // key -> { key, label, kind, vol, verses: [] }
  const node = (key, label, kind, vol) => {
    let n = nodes.get(key);
    if (!n) nodes.set(key, (n = { key, label, kind, vol, verses: [] }));
    return n;
  };
  /** `index` is where the name stands in the verse. */
  const resolve = (name, verseId, placeCtx, index) => {
    const v = verses[verseId];
    const vol = volOf(v.book);
    const fullNode = (who) => node(`${who.label}@full`, who.label, who.kind, who.kind === "place" ? "all" : vol);
    const surnames = FULL_NAME_VOLUMES.has(vol);
    if (surnames) {
      const who = full.named(name, verseId, index);
      if (who) return fullNode(who);
    }
    const kind = kindOf.get(name);
    if (!kind) return null;
    if (surnames && kind === "person" && full.onItsOwn(name, verseId)) return node(`${name}@${vol}`, name, kind, vol);
    // A person's name used as a place ("land of Nephi") is its own place node.
    if (placeCtx && kind === "person") return node(`${name}@${vol}:place`, `${name} (land)`, "place", vol);
    if (kind === "person") {
      // Patriarchs named together ("the God of Abraham, Isaac, and Jacob") are the patriarchs, but "my servant Joseph" isn't.
      const servant = surnames && /\bservants? $/.test(v.text.slice(0, index));
      if (surnames && name === "Joseph" && /\bdescendant of (?:Jesse, as well as of )?$/.test(v.text.slice(0, index))) return node(`${name}@ot`, name, "person", "ot");
      if ((name === "Jacob" || name === "Joseph" || name === "Israel") && vol !== "ot" && !servant && /\bIsaac\b|house of (?:Jacob|Joseph|Israel)|Joseph (?:who was carried|of old|of Egypt)|Egypt/.test(v.text))
        return node(`${name}@ot`, name, "person", "ot");
      if (vol === "bofm") for (const s of splits) if (s.name === name && verseId >= s.from && verseId <= s.to) return node(`${s.label}@bofm`, s.label, "person", "bofm");
      const who = surnames && full.meant(name, verseId, index);
      if (who) return fullNode(who);
      if (SAME_EVERYWHERE.has(name)) return node(`${name}@all`, name, "person", "all");
    }
    if (kind === "place" || kind === "people") {
      // Places and peoples don't change by volume (Jerusalem is Jerusalem).
      return node(`${name}@all:${kind}`, name, kind, "all");
    }
    return node(`${name}@${vol}`, name, kind, vol);
  };
  const byVerse = new Map();
  const joined = new Set(); // names some of whose verses went to a full name: "Edward@dc"
  for (const m of mentions) {
    const n = resolve(m.name, m.verse, m.place, m.index);
    if (!n) continue;
    if (n.key.endsWith("@full")) joined.add(`${m.name}@${volOf(verses[m.verse].book)}`);
    if (n.verses[n.verses.length - 1] !== m.verse) n.verses.push(m.verse);
    if (!byVerse.has(m.verse)) byVerse.set(m.verse, new Set());
    byVerse.get(m.verse).add(n.key);
  }

  // --- 3. Family links ---
  const family = []; // [child key, parent key, verse id]
  const seenLink = new Set();
  const link = (m, child, parent, verseId) => {
    const c = resolve(m[child], verseId, false, m.indices[child][0]), p = resolve(m[parent], verseId, false, m.indices[parent][0]);
    if (!c || !p || c === p || c.kind !== "person" || p.kind !== "person") return;
    const key = `${c.key}>${p.key}`;
    if (seenLink.has(key)) return;
    seenLink.add(key);
    family.push([c.key, p.key, verseId]);
  };
  const NAME = "([A-Z][a-z]+(?:-[A-Za-z][a-z]+)*)";
  const sonOf = new RegExp(`${NAME},? (?:who was )?(?:the |a )?(?:son|daughter) of ${NAME}`, "gd");
  const wasSonOf = new RegExp(`${NAME} was (?:the |a )?(?:son|daughter|descendant) of ${NAME}`, "gd");
  const begat = new RegExp(`${NAME} begat ${NAME}`, "gd");
  for (const v of verses) {
    for (const m of v.text.matchAll(sonOf)) link(m, 1, 2, v.id);
    for (const m of v.text.matchAll(wasSonOf)) link(m, 1, 2, v.id);
    for (const m of v.text.matchAll(begat)) link(m, 2, 1, v.id);
  }

  // --- 4. Output: nodes with their verses (the browser draws networks for any scope from these) ---
  // One verse is enough for a full name, and for what's left of a name once its full names are joined ("my servant Edward").
  const kept = [...nodes.values()].filter((n) => n.verses.length >= 2 || n.key.endsWith("@full") || joined.has(n.key) || family.some(([c, p]) => c === n.key || p === n.key));
  kept.sort((a, b) => b.verses.length - a.verses.length);
  const index = new Map(kept.map((n, i) => [n.key, i]));
  return {
    nodes: kept.map((n) => [n.label, n.kind, n.vol, n.verses]),
    family: family.filter(([c, p]) => index.has(c) && index.has(p)).map(([c, p, v]) => [index.get(c), index.get(p), v]),
  };
}
