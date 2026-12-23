// People, places and peoples, found in the text itself (no copied dictionary): capitalized words in
// the middle of sentences that are rarely written in lowercase. Each name is sorted into a person,
// a place or a people from the words around it ("land of X" vs "X said", "-ites"). Names that
// several people share are kept apart by volume, and the best-known Book of Mormon namesakes, places and
// peoples too, by where they appear (SPLITS), with the verses that name someone else set apart one by one (SETTLED). Family links come from "X the son of Y" and "Y begat X". The people of the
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

/** Names that refer to the same person wherever they appear, but for the Book of Mormon namesakes in SPLITS and SETTLED. */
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
  ["Nephi", "Nephi (son of Helaman)", "hel 3", "hel 16"],
  ["Nephi", "Nephi (disciple)", "3-ne 1", "3-ne 30"],
  ["Nephi", "Nephi (son of Nephi)", "4-ne 1", "4-ne 1"],
  ["Alma", "Alma the Elder", "mosiah 17", "mosiah 26"],
  ["Alma", "Alma the Younger", "mosiah 27", "alma 63"],
  ["Helaman", "Helaman (son of Alma)", "alma 31", "alma 62"],
  ["Helaman", "Helaman (son of Helaman)", "alma 63", "hel 3"],
  ["Moroni", "Captain Moroni", "alma 43", "hel 1"],
  ["Moroni", "Moroni (son of Mormon)", "morm 6", "moro 10"],
  ["Mosiah", "Mosiah (father of Benjamin)", "omni 1", "w-of-m 1"],
  ["Mosiah", "King Mosiah (son of Benjamin)", "mosiah 1", "alma 63"],
  ["Lehi", "Lehi (commander)", "alma 43", "hel 1"],
  ["Lehi", "Lehi (son of Helaman)", "hel 3", "hel 16"],
  ["Lehi", "Lehi (father of Nephi)", "1-ne 1", "moro 10"],
  ["Ammon", "Ammon (explorer)", "mosiah 7", "mosiah 22"],
  ["Ammon", "Ammon (son of Mosiah)", "mosiah 27", "alma 63"],
  ["Benjamin", "King Benjamin", "omni 1", "moro 10"],
  ["Jacob", "Jacob (brother of Nephi)", "1-ne 18", "w-of-m 1"],
  ["Jacob", "Jacob (Zoramite leader)", "alma 52", "alma 52"],
  ["Jacob", "King Jacob", "3-ne 7", "3-ne 9"],
  ["Joseph", "Joseph (brother of Nephi)", "1-ne 18", "jacob 1"],
  // Men who share a Bible figure's name. Outside these ranges the name is still the Bible's (Noah and the flood, Alma 10:22).
  ["Enos", "Enos (son of Jacob)", "jacob 7", "jarom 1"], // "I said unto my son Enos" (Jacob 7:27)
  ["Noah", "King Noah", "mosiah 7", "alma 5"], // "Zeniff conferred the kingdom upon Noah, one of his sons" (Mosiah 11:1)
  ["Noah", "King Noah", "alma 25", "alma 43"], // "Amulon and his brethren, who were the priests of Noah" (Alma 25:4)
  ["Noah", "Noah (son of Corihor)", "ether 7", "ether 7"], // "among the sons of Corihor" (7:14)
  ["Aaron", "Aaron (son of Mosiah)", "mosiah 27", "alma 31"], // "the sons of Mosiah … Ammon, and Aaron" (Mosiah 27:34)
  ["Aaron", "Aaron (Lamanite king)", "morm 2", "morm 2"], // "the Lamanites had a king, and his name was Aaron" (2:9)
  ["Aaron", "Aaron (son of Heth)", "ether 1", "ether 10"], // "Heth begat Aaron" (10:31)
  ["Seth", "Seth (son of Shiblon)", "ether 1", "ether 11"], // "Seth was the son of Shiblon" (1:11)
  ["Shem", "Shem (commander)", "morm 6", "morm 6"], // "had fallen with their ten thousand each" (6:14)
  ["Isaiah", "Isaiah (disciple)", "3-ne 19", "3-ne 19"], // "these were the names of the disciples whom Jesus had chosen" (19:4)
  ["Jeremiah", "Jeremiah (disciple)", "3-ne 19", "3-ne 19"],
  ["Zedekiah", "Zedekiah (disciple)", "3-ne 19", "3-ne 19"],
  // Places and peoples who share a name with the Bible's, or with each other.
  ["Sidon", "Sidon (river)", "alma 2", "morm 1"], // "the river Sidon, which ran by the land of Zarahemla" (Alma 2:15)
  ["Jerusalem", "Jerusalem (Lamanite city)", "alma 21", "alma 21"], // "a great city, which was called Jerusalem", named "after the land of their fathers' nativity" (21:1-2)
  ["Jerusalem", "Jerusalem (Lamanite city)", "alma 24", "alma 24"], // the Lamanites "in the land of Amulon … Helam … Jerusalem" (24:1)
  ["Jerusalem", "Jerusalem (Lamanite city)", "3-ne 9", "3-ne 9"], // drowned with the cities of "this land" (9:1, 7); the Bible's still has people in it (10:5; 16:4)
  ["Midian", "Midian (land)", "alma 24", "alma 24"], // Ammon and his brethren "came forth to the land of Midian", and on to the land of Ishmael (24:5)
  ["Jordan", "Jordan (city)", "morm 5", "morm 5"], // "we had fled to the city of Jordan" (5:3)
  ["Ramah", "Ramah (hill)", "ether 15", "ether 15"], // "the hill Ramah … where my father Mormon did hide up the records" (15:11)
  ["Ephraim", "Ephraim (hill)", "ether 7", "ether 7"], // "he came to the hill Ephraim, and he did molten out of the hill" (7:9)
  ["Gilgal", "Gilgal (city)", "3-ne 9", "3-ne 9"], // "the city of Gilgal have I caused to be sunk" (9:6)
  ["Gilgal", "Gilgal (commander)", "morm 6", "morm 6"], // "Gilgal had fallen with his ten thousand" (6:14)
  ["Gilgal", "Gilgal (valley)", "ether 13", "ether 13"], // "they did meet in the valley of Gilgal" (13:27)
  ["Amalekites", "Amalekites (Nephite dissenters)", "alma 21", "alma 43"], // "all those who had dissented from the Nephites, who were Amalekites and Zoramites" (43:13)
];

/** Labels of places in SPLITS and SETTLED: "Sidon (river)", "Jerusalem (Lamanite city)". */
const PLACE_LABEL = /\b(?:land|city|river|hill|valley)\)$/;

/** Joseph of Egypt and his father, wherever the text speaks of their descendants or their God ("the seed of Joseph", "the Mighty One of Jacob"). */
const OF_OLD = /\b(?:(?:seed|remnant|loins|descendants?|sons|tribes|coat|God|One) of|(?:our|your) father) $/;
/** In the books after Nephi's own, the nation and its records, not whoever is named Nephi in that chapter ("the people of Nephi"). */
const NATION = /\b(?:people|children|descendants?|plates) of $/;
/** Not a place but the flood: "the waters of Noah should no more go over the earth" (Isaiah 54:9; 3 Nephi 22:9). */
const FLOOD = /\bwaters of $/;

/**
 * Verses whose own words name someone other than their chapter's range would: [verse, name, which one, label], where
 * "which one" counts the name within the verse (0 for each). "(land)" makes it a place, "(of old)" the Old Testament's
 * Joseph, Jacob or King Zedekiah, and the bare name leaves it open. Read the verse, and any it leans on, before adding one; where the
 * text doesn't settle it ("the prophecies of Alma", Helaman 4:21), say so by leaving it open.
 */
const SETTLED = [
  // The father, in the chapters about his son.
  ["mosiah 27:1", "Alma", 0, "Alma the Elder"], // "complain to their leaders", before his son is named (27:8)
  ["mosiah 27:8", "Alma", 1, "Alma the Elder"], // "one of the sons of Alma … called Alma, after his father"
  ["mosiah 27:14", "Alma", 0, "Alma the Elder"], // "his servant, Alma, who is thy father"
  ["mosiah 28:20", "Alma", 2, "Alma the Elder"], // "Alma, who was the son of Alma"
  ["mosiah 29:47", "Alma", 0, "Alma the Elder"], // "Alma, who was the founder of their church"
  ["alma 4:4", "Alma", 2, "Alma the Elder"], // "by the hand of his father Alma"
  ["alma 5:3", "Alma", 2, "Alma the Elder"], // "I, Alma, having been consecrated by my father, Alma"
  ["alma 5:11", "Alma", 0, "Alma the Elder"], // "did not my father Alma believe"
  ["3-ne 5:12", "Alma", 0, "Alma the Elder"], // "the land in which Alma did establish the church" (Mosiah 18)
  ["hel 5:41", "Alma", 0, "Alma the Younger"], // "Alma, and Amulek, and Zeezrom" (Alma 15:12, 16)
  ["hel 6:25", "Alma", 0, "Alma the Younger"], // what "Alma commanded his son" (Alma 37:27-29)
  ["ether 12:13", "Alma", 0, "Alma the Younger"], // "Alma and Amulek", and the prison that fell (Alma 14:27)
  ["mosiah 24:20", "Alma", 2, "Alma (land)"], // "they called the valley Alma"

  ["mosiah 1:2", "Helaman", 0, "Helaman (son of Benjamin)"], // "their names Mosiah, and Helorum, and Helaman"
  ["alma 63:1", "Helaman", 0, "Helaman (son of Alma)"], // "delivered unto Helaman by Alma"
  ["alma 63:11", "Helaman", 1, "Helaman (son of Alma)"], // "the son of Helaman, who was called Helaman"
  ["alma 63:17", "Helaman", 0, "Helaman (son of Alma)"], // "the account of Alma, and Helaman his son"
  ["hel 2:2", "Helaman", 2, "Helaman (son of Alma)"], // "Helaman, who was the son of Helaman"
  ["hel 6:26", "Helaman", 0, "Helaman (son of Alma)"], // the records Alma's son received (6:25)
  ["hel 4:14", "Helaman", 0, "Helaman (son of Helaman)"], // "Nephi and Lehi, who were the sons of Helaman"
  ["hel 5:5", "Helaman", 0, "Helaman (son of Helaman)"], // "their father Helaman"
  ["hel 5:13", "Helaman", 0, "Helaman (son of Helaman)"], // "the words which Helaman taught to his sons"
  ["hel 7:1", "Helaman", 0, "Helaman (son of Helaman)"], // "Nephi, the son of Helaman"
  ["hel 16:25", "Helaman", 0, "Helaman (son of Helaman)"], // "the record of Helaman and his sons"
  ["3-ne 1:2", "Helaman", 0, "Helaman (son of Helaman)"], // "Nephi, the son of Helaman"

  ["mosiah 10:13", "Nephi", 0, "Nephi (son of Lehi)"], // "he took the lead of their journey in the wilderness"
  ["alma 3:6", "Nephi", 0, "Nephi (son of Lehi)"], // "their brethren, who consisted of Nephi, Jacob, and Joseph, and Sam"
  ["alma 3:14", "Nephi", 0, "Nephi (son of Lehi)"], // "the words which he said to Nephi: Behold, the Lamanites have I cursed"
  ["alma 3:17", "Nephi", 0, "Nephi (son of Lehi)"], // "the promises of the Lord unto Nephi and to his seed"
  ["alma 10:3", "Nephi", 0, "Nephi (son of Lehi)"], // "Nephi, who was the son of Lehi"
  ["alma 27:23", "Nephi", 0, "Nephi (land)"], // "the land Jershon and the land Nephi"
  ["alma 47:31", "Nephi", 0, "Nephi (land)"], // "he entered the city Nephi"
  ["hel 7:7", "Nephi", 0, "Nephi (son of Lehi)"], // "when my father Nephi first came out of the land of Jerusalem"
  ["3-ne 1:2", "Nephi", 1, "Nephi (son of Helaman)"], // "Nephi, the son of Helaman … his son Nephi"
  ["3-ne 1:10", "Nephi", 2, "Nephi (son of Helaman)"], // "Nephi, the son of Nephi"
  ["3-ne 2:9", "Nephi", 1, "Nephi (son of Helaman)"], // "Nephi, who was the father of Nephi"
  ["ether 12:14", "Nephi", 0, "Nephi (son of Helaman)"], // the Lamanites "baptized with fire" (Helaman 5:43-45)
  ["ether 12:14", "Lehi", 0, "Lehi (son of Helaman)"],

  ["alma 3:6", "Jacob", 0, "Jacob (brother of Nephi)"],
  ["alma 3:6", "Joseph", 0, "Joseph (brother of Nephi)"],
  ["2-ne 3:6", "Joseph", 0, "Joseph (of old)"], // goes on from the Joseph "carried captive into Egypt" (3:4)
  ["2-ne 3:7", "Joseph", 0, "Joseph (of old)"],
  ["2-ne 3:14", "Joseph", 0, "Joseph (of old)"],
  ["2-ne 3:16", "Joseph", 0, "Joseph (of old)"],
  ["2-ne 4:3", "Joseph", 0, "Joseph (of old)"], // "the prophecies of Joseph", "who was carried into Egypt" (4:1)
  ["2-ne 25:21", "Joseph", 0, "Joseph"], // "his seed should never perish": promised to both (2 Nephi 3:3, 16)
  ["1-ne 20:12", "Jacob", 0, "Jacob (of old)"], // Isaiah: "O Jacob, and Israel my called"
  ["1-ne 20:20", "Jacob", 0, "Jacob (of old)"], // "The Lord hath redeemed his servant Jacob"
  ["1-ne 21:5", "Jacob", 0, "Jacob (of old)"], // "to bring Jacob again to him—though Israel be not gathered"
  ["2-ne 19:8", "Jacob", 0, "Jacob (of old)"], // "his word unto Jacob and it hath lighted upon Israel"
  ["alma 46:24", "Jacob", 0, "Jacob (of old)"], // "the words of Jacob, before his death", on Joseph's coat
  ["alma 46:26", "Jacob", 0, "Jacob (of old)"],

  ["alma 16:5", "Lehi", 0, "Lehi (son of Zoram)"], // "his name was Zoram, and he had two sons, Lehi and Aha"
  ["alma 49:8", "Lehi", 0, "Lehi (father of Nephi)"], // "never had been known among the children of Lehi"
  ["alma 50:19", "Lehi", 0, "Lehi (father of Nephi)"], // the Lord's words "which he spake unto Lehi" (50:20)
  ["alma 56:3", "Lehi", 0, "Lehi (father of Nephi)"], // "Laman, who was the eldest son of our father Lehi"
  ["hel 6:10", "Lehi", 2, "Lehi (father of Nephi)"], // "the Lord did bring … Lehi into the land south"
  ["hel 8:22", "Lehi", 0, "Lehi (father of Nephi)"], // "Our father Lehi was driven out of Jerusalem"
  ["hel 6:10", "Lehi", 1, "Lehi (land)"], // "the land south was called Lehi"
  ["alma 50:15", "Lehi", 0, "Lehi (land)"], // a city "which they called Lehi"
  ["alma 50:28", "Lehi", 0, "Lehi (land)"], // "the people of Lehi", of "the land of Lehi" (50:25)
  ["alma 50:36", "Lehi", 0, "Lehi (land)"],
  ["alma 51:1", "Lehi", 0, "Lehi (land)"],

  ["mosiah 2:32", "Mosiah", 0, "Mosiah (father of Benjamin)"], // Benjamin: "spoken of by my father Mosiah"
  ["hel 4:22", "Mosiah", 0, "King Mosiah (son of Benjamin)"], // "the laws of Mosiah" (Mosiah 29:11; Alma 1:1)
  ["3-ne 2:5", "Mosiah", 0, "King Mosiah (son of Benjamin)"], // "an hundred years" since the last king
  ["ether 4:1", "Mosiah", 0, "King Mosiah (son of Benjamin)"], // the Jaredite record he kept (Mosiah 28:11-19)
  ["w-of-m 1:1", "Moroni", 0, "Moroni (son of Mormon)"], // Mormon: "my son Moroni"
  ["alma 50:13", "Moroni", 0, "Moroni (land)"], // "they called the name of the city Moroni"
  ["3-ne 9:4", "Moroni", 0, "Moroni (land)"], // "that great city Moroni"
  ["hel 3:12", "Ammon", 0, "Ammon (son of Mosiah)"], // "the people of Ammon, who were Lamanites by birth" (Alma 27:26)
  ["ether 12:15", "Ammon", 0, "Ammon (son of Mosiah)"], // "Ammon and his brethren … among the Lamanites"
  ["hel 5:21", "Ammon", 0, "Ammon (explorer)"], // "cast by the servants of Limhi" (Mosiah 7:6-7)

  ["alma 8:13", "Aaron", 0, "Aaron (land)"], // "the city which was called Aaron"
  ["moro 9:17", "Aaron", 0, "Aaron"], // "the army of Aaron", in Mormon's own war: the king of Mormon 2:9 or another, it doesn't say
  ["morm 2:20", "Shem", 0, "Shem (land)"], // "the land which was called Shem"

  ["1-ne 1:4", "Zedekiah", 0, "Zedekiah (of old)"], // "Zedekiah, king of Judah"
  ["1-ne 5:12", "Zedekiah", 0, "Zedekiah (of old)"], // "Zedekiah, king of Judah"
  ["1-ne 5:13", "Zedekiah", 0, "Zedekiah (of old)"], // "the reign of Zedekiah", goes on from 5:12
  ["omni 1:15", "Zedekiah", 0, "Zedekiah (of old)"], // "Zedekiah, king of Judah, was carried away captive into Babylon"
  ["hel 6:10", "Zedekiah", 0, "Zedekiah (of old)"], // the father of Mulek, as in 8:21
  ["hel 8:21", "Zedekiah", 0, "Zedekiah (of old)"], // his sons were slain when "Jerusalem was destroyed", "all except it were Mulek"
  ["3-ne 20:24", "Samuel", 0, "Samuel (of old)"], // "all the prophets from Samuel and those that follow after", after Moses, as in Acts 3:22-24
  ["4-ne 1:19", "Amos", 0, "Amos (son of Nephi)"], // "Nephi … died, and his son Amos kept it"
  ["4-ne 1:21", "Amos", 1, "Amos (son of Nephi)"], // "Amos died also … and his son Amos kept the record"
  ["4-ne 1:21", "Amos", 2, "Amos (son of Amos)"],
  ["4-ne 1:47", "Amos", 0, "Amos (son of Amos)"], // died in the 305th year; his father had died in the 194th (1:21)
];

const PLACE_BEFORE = /\b(?:land|lands|city|cities|borders|wilderness|valley|waters|river|hill|mount|mountain|sea|plains?|plain|country|coasts?|region|wall|gate|tower|tribe|daughters?|inhabitants|kings?|province|cave|fortress|place|regions|quarters) of $/i;
const PEOPLE_ENDING = /(?:ites|ians|ines|ims)$/;

/** Whether a mention at `before` (text just before the name) uses the name as a place. */
const isPlaceContext = (before) => PLACE_BEFORE.test(before.slice(-40));

/** Every capitalized word of a verse, hyphens and all ("Anti-Nephi-Lehi" is not a Nephi). The reader counts names the same way. */
const NAMES = /\b([A-Z][a-z]+(?:-[A-Za-z][a-z]+)*)\b/g;

export function names({ books, verses }) {
  const volOf = (bi) => books[bi].v;
  // --- 1. Find candidates and their contexts ---
  const stats = new Map(); // name -> { cap, low, person, place, byVol: Map }
  const low = new Map();
  for (const v of verses) for (const w of v.text.matchAll(/\b[a-z][a-z]+\b/g)) low.set(w[0], (low.get(w[0]) ?? 0) + 1);
  const mentions = []; // { name, verse, index, place: bool }
  for (const v of verses) {
    for (const m of v.text.matchAll(NAMES)) {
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

  const ownBooks = at("w-of-m 1").last; // where "the people of Nephi" are Lehi's son's own people
  const settled = new Map(); // "verse id|name" -> [{ nth, label, row }]
  for (const row of SETTLED) {
    const [ref, name, nth, label] = row;
    const [chapter, verse] = ref.split(":");
    const key = `${at(chapter).first + Number(verse) - 1}|${name}`;
    if (!settled.has(key)) settled.set(key, []);
    settled.get(key).push({ nth, label, row });
  }
  const applied = new Set(); // the rows of SETTLED that found their name

  const nodes = new Map(); // key -> { key, label, kind, vol, verses: [] }
  const node = (key, label, kind, vol) => {
    let n = nodes.get(key);
    if (!n) nodes.set(key, (n = { key, label, kind, vol, verses: [] }));
    return n;
  };
  /** The entry a label in SPLITS or SETTLED stands for. "(land)" is shared with "the land of X" found by context. */
  const labelled = (name, label) => {
    if (label.endsWith(" (land)")) return node(`${name}@bofm:place`, label, "place", "bofm");
    return node(`${label}@bofm`, label, PLACE_LABEL.test(label) ? "place" : kindOf.get(name) === "people" ? "people" : "person", "bofm");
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
    const rows = settled.get(`${verseId}|${name}`);
    if (rows) {
      const nth = [...v.text.slice(0, index + name.length).matchAll(NAMES)].filter((m) => m[1] === name).length;
      const s = rows.find((r) => !r.nth || r.nth === nth);
      if (s) {
        applied.add(s.row);
        if (s.label.endsWith(" (of old)")) return node(`${name}@ot`, name, "person", "ot");
        return labelled(name, s.label);
      }
    }
    if (surnames && kind === "person" && full.onItsOwn(name, verseId)) return node(`${name}@${vol}`, name, kind, vol);
    // A person's name used as a place ("land of Nephi") is its own place node.
    if (placeCtx && kind === "person" && !(name === "Noah" && FLOOD.test(v.text.slice(0, index)))) return node(`${name}@${vol}:place`, `${name} (land)`, "place", vol);
    const split = vol === "bofm" && splits.find((s) => s.name === name && verseId >= s.from && verseId <= s.to);
    if (kind === "person") {
      // Patriarchs named together ("the God of Abraham, Isaac, and Jacob") are the patriarchs, but "my servant Joseph" isn't.
      const servant = surnames && /\bservants? $/.test(v.text.slice(0, index));
      if (surnames && name === "Joseph" && /\bdescendant of (?:Jesse, as well as of )?$/.test(v.text.slice(0, index))) return node(`${name}@ot`, name, "person", "ot");
      if ((name === "Jacob" || name === "Joseph" || name === "Israel") && vol !== "ot" && !servant && /\bIsaac\b|house of (?:Jacob|Joseph|Israel)|Joseph (?:who was carried|of old|of Egypt)|Egypt/.test(v.text))
        return node(`${name}@ot`, name, "person", "ot");
      const before = v.text.slice(0, index);
      if (vol === "bofm" && (name === "Jacob" || name === "Joseph") && OF_OLD.test(before)) return node(`${name}@ot`, name, "person", "ot");
      if (vol === "bofm" && name === "Nephi" && verseId > ownBooks && NATION.test(before)) return node(`${name}@bofm`, name, "person", "bofm");
      if (split) return labelled(name, split.label);
      const who = surnames && full.meant(name, verseId, index);
      if (who) return fullNode(who);
      if (SAME_EVERYWHERE.has(name)) return node(`${name}@all`, name, "person", "all");
    }
    if (kind === "place" || kind === "people") {
      // Places and peoples don't change by volume (Jerusalem is Jerusalem), but for the Book of Mormon's own (SPLITS).
      if (split) return labelled(name, split.label);
      return node(`${name}@all:${kind}`, name, kind, "all");
    }
    return node(`${name}@${vol}`, name, kind, vol);
  };
  const byVerse = new Map();
  const joined = new Set(); // names some of whose verses went to a full name: "Edward@dc"
  const inTurn = new Map(); // "verse id|name" -> who each one in the verse is, in order
  for (const m of mentions) {
    const n = resolve(m.name, m.verse, m.place, m.index);
    const turn = `${m.verse}|${m.name}`;
    if (!inTurn.has(turn)) inTurn.set(turn, []);
    inTurn.get(turn).push(n?.key);
    if (!n) continue;
    if (n.key.endsWith("@full")) joined.add(`${m.name}@${volOf(verses[m.verse].book)}`);
    if (n.verses[n.verses.length - 1] !== m.verse) n.verses.push(m.verse);
    if (!byVerse.has(m.verse)) byVerse.set(m.verse, new Set());
    byVerse.get(m.verse).add(n.key);
  }

  const missed = SETTLED.filter((row) => !applied.has(row));
  if (missed.length) throw new Error(`SETTLED rows that match no name in their verse: ${missed.map((r) => r.slice(0, 3).join(" ")).join("; ")}`);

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
  // One verse is enough for a full name, for what's left of a name once its full names are joined ("my servant Edward"),
  // and for a Book of Mormon namesake ("Lehi (son of Zoram)").
  const few = new Set([...SPLITS.flatMap(([name, label]) => [name, label]), ...SETTLED.map((r) => r[3])]);
  const kept = [...nodes.values()].filter((n) => n.verses.length >= 2 || n.key.endsWith("@full") || joined.has(n.key) || (n.vol === "bofm" && few.has(n.label)) || family.some(([c, p]) => c === n.key || p === n.key));
  kept.sort((a, b) => b.verses.length - a.verses.length);
  const index = new Map(kept.map((n, i) => [n.key, i]));
  return {
    nodes: kept.map((n) => [n.label, n.kind, n.vol, n.verses]),
    family: family.filter(([c, p]) => index.has(c) && index.has(p)).map(([c, p, v]) => [index.get(c), index.get(p), v]),
    // Verses where one name means more than one entry ("Alma, who was the son of Alma"), so a tap finds the right one.
    // Full names are told apart by the words beside them instead (nameAtVerse).
    inTurn: [...inTurn]
      .filter(([, keys]) => new Set(keys.filter((k) => index.has(k))).size > 1 && !keys.some((k) => k?.endsWith("@full")))
      .map(([turn, keys]) => [Number(turn.split("|")[0]), turn.split("|")[1], keys.map((k) => index.get(k) ?? null)]),
  };
}
