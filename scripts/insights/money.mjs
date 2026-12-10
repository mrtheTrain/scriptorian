// Money in scripture: KJV weights and coins, and the Nephite measures of Alma 11, counted from our
// own text. Every equivalence below is one the verses themselves state; each is checked against the
// verse's words when the data is built, so a change in the text fails loudly instead of drifting.
// No modern values, no gram weights, no outside numismatic claims.
import { parseNumber } from "./corpus.mjs";

/** parseNumber, plus the KJV's "a thousand", "an hundred" and "threescore". */
const SCORES = { threescore: "sixty", fourscore: "eighty", score: "twenty" };
export const kjvNumber = (s) =>
  s ? parseNumber(s.replace(/\ban? (hundred|thousand)\b/g, "one $1").replace(/\b(threescore|fourscore|score)\b/g, (w) => SCORES[w])) : null;

const inAlma11 = (v, book) => book.b === "alma" && v.chapter === 11;

/**
 * Terms by group. `forms`: words or phrases counted (a phrase is matched word for word).
 * `sense`: for words that often mean something else, a note and a test of one use
 * (tokens, index, verse, book) -> counted or not.
 */
export const MONEY = [
  {
    id: "weights",
    label: "Weights of silver and gold",
    terms: [
      { term: "shekel", forms: ["shekel", "shekels"] },
      { term: "talent", forms: ["talent", "talents"], sense: { note: "a weight or sum of silver and gold, and the talents of the parables; not a gift to improve upon (Ether 12, D&C 60, 82)", test: (t, i, v, b) => b.v !== "dc" && b.b !== "ether" } },
      { term: "pound", forms: ["pound", "pounds"], sense: { note: "pounds of silver and gold, and the pounds of Luke 19; not a pound of ointment or an hundred pound weight of myrrh", test: (t, i) => t[i + 1] !== "weight" && !(t[i + 1] === "of" && t[i + 2] === "ointment") } },
      { term: "bekah", forms: ["bekah"] },
      { term: "gerah", forms: ["gerah", "gerahs"] },
      { term: "maneh", forms: ["maneh"] },
      { term: "dram", forms: ["dram", "drams"] },
      { term: "silverling", forms: ["silverling", "silverlings"] },
    ],
  },
  {
    id: "coins",
    label: "Coins and pieces",
    terms: [
      { term: "pieces of silver", forms: ["pieces of silver", "piece of silver"] },
      { term: "penny", forms: ["penny", "pence", "pennyworth"] },
      { term: "farthing", forms: ["farthing", "farthings"] },
      { term: "mite", forms: ["mite", "mites"] },
      { term: "tribute money", forms: ["tribute money"] },
      { term: "piece of money", forms: ["piece of money", "pieces of money"] },
      { term: "pieces of gold", forms: ["pieces of gold", "piece of gold"] },
    ],
  },
  {
    id: "nephite",
    label: "Nephite gold and silver (Alma 11)",
    terms: [
      { term: "senine", forms: ["senine", "senines"] },
      { term: "senum", forms: ["senum", "senums"] },
      { term: "seon", forms: ["seon", "seons"] },
      { term: "shum", forms: ["shum", "shums"], sense: { note: "the Nephite measure, not the land and people of Shum (Moses 7)", test: (t, i, v, b) => inAlma11(v, b) } },
      { term: "limnah", forms: ["limnah", "limnahs"] },
      { term: "amnor", forms: ["amnor", "amnors"], sense: { note: "the Nephite measure, not Amnor the spy (Alma 2:22)", test: (t, i, v, b) => inAlma11(v, b) } },
      { term: "ezrom", forms: ["ezrom", "ezroms"] },
      { term: "onti", forms: ["onti", "onties"] },
      { term: "shiblon", forms: ["shiblon", "shiblons"], sense: { note: "the Nephite measure, not Alma's son Shiblon or Shiblon of Ether 1", test: (t, i, v, b) => inAlma11(v, b) } },
      { term: "shiblum", forms: ["shiblum", "shiblums"] },
      { term: "leah", forms: ["leah", "leahs"], sense: { note: "the Nephite measure, not Leah, Jacob's wife", test: (t, i, v, b) => inAlma11(v, b) } },
      { term: "antion", forms: ["antion", "antions"] },
    ],
  },
  {
    id: "money",
    label: "The word “money”",
    terms: [{ term: "money", forms: ["money"] }],
  },
];

/**
 * Text-internal equivalences. `at`: [book, chapter, verse] of each verse; `must`: words the verse
 * has to contain (checked at build time). `says`: what the text states, in plain words.
 */
const EQUIVALENCES = [
  { id: "penny-day", title: "A penny a day", at: [["matt", 20, 2]], must: [/for a penny a day/], says: "In the parable of the labourers, the householder agrees to pay a penny for a day in his vineyard." },
  { id: "tribute-penny", title: "The tribute money is a penny", at: [["matt", 22, 19]], must: [/tribute money/, /a penny/], says: "Asked for the tribute money, they bring Jesus a penny." },
  { id: "wheat-penny", title: "A measure of wheat for a penny", at: [["rev", 6, 6]], must: [/A measure of wheat for a penny/], says: "In John's vision, a measure of wheat sells for a penny, and three measures of barley for a penny." },
  { id: "mites", title: "Two mites make a farthing", at: [["mark", 12, 42]], must: [/two mites, which make a farthing/], says: "The poor widow casts in two mites, “which make a farthing”." },
  { id: "sparrows", title: "Sparrows for farthings", at: [["matt", 10, 29], ["luke", 12, 6]], must: [/two sparrows sold for a farthing/, /five sparrows sold for two farthings/], says: "Two sparrows for a farthing in Matthew; five sparrows for two farthings in Luke." },
  { id: "gerahs", title: "A shekel is twenty gerahs", find: /twenty gerahs/, says: "The law gives the shekel of the sanctuary as twenty gerahs." },
  { id: "bekah", title: "A bekah is half a shekel", at: [["ex", 38, 26]], must: [/A bekah for every man, that is, half a shekel/], says: "Each man numbered gives a bekah, “that is, half a shekel”." },
  { id: "maneh", title: "Sixty shekels to the maneh", at: [["ezek", 45, 12]], must: [/shall be your maneh/], says: "Ezekiel's maneh is twenty, five and twenty, and fifteen shekels.", compute: "maneh" },
  { id: "talent", title: "The talent, by Exodus's arithmetic", at: [["ex", 38, 25], ["ex", 38, 26]], must: [/an hundred talents/, /half a shekel/], says: "The silver given at a half shekel a head is reported as talents and shekels; the two together imply how many shekels make a talent.", compute: "talent" },
  { id: "senum", title: "A senine of gold, a senum of silver", at: [["alma", 11, 3], ["alma", 11, 7]], must: [/a senine of gold for a day, or a senum of silver/, /for a measure of barley/], says: "A Nephite judge's wage for a day was a senine of gold or a senum of silver, which were equal; either bought a measure of barley or of every kind of grain." },
];

/** The ladder of Alma 11, in senines (= senums). `value` reads the earlier rungs. */
const ALMA11 = [
  { unit: "senine", metal: "gold", verse: 3, must: /a senine of gold/, says: "the measure the others are reckoned from", value: () => 1 },
  { unit: "senum", metal: "silver", verse: 7, must: /A senum of silver was equal to a senine of gold/, says: "equal to a senine of gold", value: (u) => u.senine },
  { unit: "seon", metal: "gold", verse: 8, must: /a seon of gold was twice the value of a senine/, says: "twice the value of a senine", value: (u) => 2 * u.senine },
  { unit: "shum", metal: "gold", verse: 9, must: /a shum of gold was twice the value of a seon/, says: "twice the value of a seon", value: (u) => 2 * u.seon },
  { unit: "limnah", metal: "gold", verse: 10, must: /a limnah of gold was the value of them all/, says: "“the value of them all”, read here as their sum", value: (u) => u.senine + u.seon + u.shum, reading: true },
  { unit: "amnor", metal: "silver", verse: 11, must: /an amnor of silver was as great as two senums/, says: "as great as two senums", value: (u) => 2 * u.senum },
  { unit: "ezrom", metal: "silver", verse: 12, must: /an ezrom of silver was as great as four senums/, says: "as great as four senums", value: (u) => 4 * u.senum },
  { unit: "onti", metal: "silver", verse: 13, must: /an onti was as great as them all/, says: "“as great as them all”, read here as their sum", value: (u) => u.senum + u.amnor + u.ezrom, reading: true },
  { unit: "shiblon", metal: null, verse: 15, must: /A shiblon is half of a senum/, says: "half of a senum: “a shiblon for half a measure of barley”", value: (u) => u.senum / 2 },
  { unit: "shiblum", metal: null, verse: 16, must: /a shiblum is a half of a shiblon/, says: "half of a shiblon", value: (u) => u.shiblon / 2 },
  { unit: "leah", metal: null, verse: 17, must: /a leah is the half of a shiblum/, says: "half of a shiblum", value: (u) => u.shiblum / 2 },
  { unit: "antion", metal: "gold", verse: 19, must: /an antion of gold is equal to three shiblons/, says: "equal to three shiblons", value: (u) => 3 * u.shiblon },
];

/** Passages to read: [book, chapter, first verse, last verse], with a phrase that must be in the range. */
const STORIES = [
  { title: "The widow's two mites", text: "A poor widow's gift at the treasury, and what Jesus says of it.", passages: [["mark", 12, 41, 44], ["luke", 21, 1, 4]], must: /two mites/ },
  { title: "The tribute money", text: "“Whose is this image and superscription?”", passages: [["matt", 22, 15, 22], ["mark", 12, 13, 17], ["luke", 20, 20, 26]], must: /penny/ },
  { title: "Thirty pieces of silver", text: "The price agreed with Judas, and what became of it; and Zechariah's thirty pieces.", passages: [["matt", 26, 14, 16], ["matt", 27, 3, 10], ["zech", 11, 12, 13]], must: /thirty pieces of silver/ },
  { title: "The coin in the fish's mouth", text: "Peter is sent to the sea for the tribute.", passages: [["matt", 17, 24, 27]], must: /piece of money/ },
  { title: "The Nephite measures and Zeezrom's six onties", text: "The law of Mosiah's wages, the ladder of gold and silver, and the bribe Amulek refused.", passages: [["alma", 11, 1, 25]], must: /six onties of silver/ },
  { title: "The parable of the talents", text: "Five, two and one; and the talent hid in the earth.", passages: [["matt", 25, 14, 30]], must: /talents/ },
  { title: "The parable of the pounds", text: "Ten servants, ten pounds: “Occupy till I come.”", passages: [["luke", 19, 11, 27]], must: /pounds/ },
  { title: "The labourers in the vineyard", text: "Every man a penny, whatever hour he came.", passages: [["matt", 20, 1, 16]], must: /penny/ },
  { title: "The piece of silver that was lost", text: "A woman sweeps the house until she finds it.", passages: [["luke", 15, 8, 10]], must: /pieces of silver/ },
  { title: "The half shekel of the sanctuary", text: "Every man numbered gives the same, rich or poor, and the silver becomes the sockets of the sanctuary.", passages: [["ex", 30, 11, 16], ["ex", 38, 25, 28]], must: /half (?:a|of a|an) shekel/ },
  { title: "Senines in the sermon at the temple", text: "“Thou hast paid the uttermost senine”, where Matthew has the uttermost farthing.", passages: [["3-ne", 12, 25, 26], ["matt", 5, 25, 26]], must: /senine/ },
];

export function money({ books, verses }) {
  const bookByB = new Map(books.map((b) => [b.b, b]));
  const idOf = (b, chapter, verse) => {
    const book = bookByB.get(b);
    if (!book) throw new Error(`money: no book ${b}`);
    let id = book.first;
    for (let k = 0; k < chapter - 1; k++) id += book.c[k];
    const v = verses[id + verse - 1];
    if (!v || v.book !== book.i || v.chapter !== chapter || v.verse !== verse) throw new Error(`money: no verse ${b} ${chapter}:${verse}`);
    return v.id;
  };
  const check = (id, re) => {
    if (!re.test(verses[id].text)) throw new Error(`money: ${books[verses[id].book].t} ${verses[id].chapter}:${verses[id].verse} no longer says ${re}`);
  };

  // ---- Counts ----
  const volWords = {};
  for (const b of books) volWords[b.v] = (volWords[b.v] ?? 0) + b.words;
  const categories = MONEY.map((cat) => ({
    id: cat.id,
    label: cat.label,
    terms: cat.terms.map((term) => {
      const forms = term.forms.map((f) => f.split(" "));
      const byVol = {};
      const ids = [];
      for (const v of verses) {
        const book = books[v.book];
        for (let i = 0; i < v.tokens.length; i++)
          for (const f of forms) {
            if (f.some((w, k) => v.tokens[i + k] !== w)) continue;
            if (term.sense && !term.sense.test(v.tokens, i, v, book)) continue;
            byVol[book.v] = (byVol[book.v] ?? 0) + 1;
            if (ids[ids.length - 1] !== v.id) ids.push(v.id);
          }
      }
      return { term: term.term, forms: term.forms, byVol, verses: ids, ...(term.sense ? { sense: term.sense.note } : {}) };
    }),
  }));

  // ---- Equivalences the text states ----
  const equivalences = EQUIVALENCES.map((e) => {
    let ids;
    if (e.find) {
      ids = verses.filter((v) => e.find.test(v.text)).map((v) => v.id);
      if (!ids.length) throw new Error(`money: nothing says ${e.find}`);
    } else {
      ids = e.at.map(([b, c, v]) => idOf(b, c, v));
      for (const re of e.must) if (!ids.some((id) => re.test(verses[id].text))) throw new Error(`money: ${e.id}: ${e.at.join(" ")} no longer says ${re}`);
    }
    let result;
    if (e.compute === "maneh") {
      const m = verses[ids[0]].text.match(/twenty shekels, five and twenty shekels, fifteen shekels/);
      if (!m) throw new Error("money: Ezekiel 45:12 changed");
      const parts = m[0].split(",").map((s) => parseNumber(s.replace("shekels", "").trim()));
      result = { parts, total: parts.reduce((a, n) => a + n, 0), unit: "shekels" };
    }
    if (e.compute === "talent") {
      const [v25, v26] = ids.map((id) => verses[id].text);
      const shekelsOver = kjvNumber(v25.match(/an hundred talents, and ([a-z ]+?) shekels/)?.[1]);
      const men = kjvNumber(v26.match(/for ([a-z ]+?) men/)?.[1]);
      if (!shekelsOver || !men) throw new Error("money: Exodus 38:25-26 changed");
      const talents = 100;
      const totalShekels = men / 2;
      result = { men, perHead: 0.5, totalShekels, talents, shekelsOver, perTalent: (totalShekels - shekelsOver) / talents };
    }
    return { id: e.id, title: e.title, says: e.says, verses: ids, ...(result ? { result } : {}) };
  });

  // ---- Alma 11's ladder ----
  const u = {};
  const alma11 = ALMA11.map((r) => {
    const id = idOf("alma", 11, r.verse);
    check(id, r.must);
    u[r.unit] = r.value(u);
    return { unit: r.unit, metal: r.metal, verse: id, says: r.says, senines: u[r.unit], ...(r.reading ? { reading: true } : {}) };
  });

  // ---- Stories ----
  const stories = STORIES.map((s) => {
    const ranges = s.passages.map(([b, c, from, to]) => [idOf(b, c, from), idOf(b, c, to)]);
    if (!ranges.some(([a, z]) => verses.slice(a, z + 1).some((v) => s.must.test(v.text)))) throw new Error(`money: “${s.title}” passages don't mention ${s.must}`);
    return { title: s.title, text: s.text, passages: ranges };
  });

  return { volWords, categories, equivalences, alma11, stories };
}
