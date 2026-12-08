// The second set of insights: book fingerprints, numbers, nature words, narrators, commandments,
// signature phrases, each book's favorite phrases, and the most connected verses.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NUMBER_WORDS, parseNumber } from "./corpus.mjs";

// ---------------------------------------------------------------------------------------------
/** Per book: verse and word counts, words per verse, letters per word, vocabulary richness, longest verse. */
export function fingerprints({ books, verses }) {
  return books.map((b) => {
    const vs = verses.slice(b.first, b.first + b.c.reduce((a, n) => a + n, 0));
    const tokens = vs.flatMap((v) => v.tokens);
    const letters = tokens.reduce((s, t) => s + t.length, 0);
    // Moving-average type-token ratio over 500-word windows (fair to long and short books alike).
    const WIN = 500;
    let ttr = 0, windows = 0;
    for (let i = 0; i + WIN <= tokens.length; i += WIN) {
      ttr += new Set(tokens.slice(i, i + WIN)).size / WIN;
      windows++;
    }
    if (!windows) ttr = new Set(tokens).size / Math.max(tokens.length, 1), (windows = 1);
    const longest = vs.reduce((a, v) => (v.tokens.length > a.tokens.length ? v : a), vs[0]);
    const sentences = vs.reduce((s, v) => s + (v.text.match(/[.?!](?=\s|$)/g)?.length ?? 1), 0);
    return {
      i: b.i,
      verses: vs.length,
      words: tokens.length,
      perVerse: Math.round((10 * tokens.length) / vs.length) / 10,
      perSentence: Math.round((10 * tokens.length) / sentences) / 10,
      letters: Math.round((100 * letters) / Math.max(tokens.length, 1)) / 100,
      richness: Math.round((1000 * ttr) / windows) / 10, // % of different words in a 500-word stretch
      longest: [longest.id, longest.tokens.length],
    };
  });
}

// ---------------------------------------------------------------------------------------------
/** Every number written in the text ("forty days", "twelve tribes"), by value. "One" is left out (it's usually a pronoun). */
export function numbers({ books, verses }) {
  const re = new RegExp(String.raw`\b(${NUMBER_WORDS})\b`, "gi");
  const byValue = new Map(); // value -> { n, byVol: {}, verses: [] }
  for (const v of verses) {
    for (const m of v.text.matchAll(re)) {
      const phrase = m[1].trim().replace(/\s+and$/i, "");
      if (/^(?:one|first|zero)$/i.test(phrase)) continue;
      // Ordinals ("the third day", "the hundredth") are dates and orders, not amounts. "Thousand" is not one.
      if (/(?:first|second|third|[^s]th|hundredth|thousandth)$/i.test(phrase) && !/thousand$/i.test(phrase)) continue;
      const value = parseNumber(phrase);
      if (!value || value < 2) continue;
      let e = byValue.get(value);
      if (!e) byValue.set(value, (e = { n: 0, byVol: {}, verses: [] }));
      e.n++;
      const vol = books[v.book].v;
      e.byVol[vol] = (e.byVol[vol] ?? 0) + 1;
      if (e.verses[e.verses.length - 1] !== v.id && e.verses.length < 400) e.verses.push(v.id);
    }
  }
  return [...byValue].map(([value, e]) => ({ value, ...e })).sort((a, b) => b.n - a.n);
}

// ---------------------------------------------------------------------------------------------
/** Word families from the natural world. Ours, simple and shown on the page. */
export const NATURE = [
  { id: "animals", label: "Animals", words: "lamb lambs sheep ox oxen bullock bullocks goat goats ram rams lion lions bear bears wolf wolves dog dogs horse horses ass asses camel camels serpent serpents dove doves eagle eagles raven ravens sparrow sparrows fish fishes locust locusts calf heifer kid swine fox foxes deer hart hind cattle flock flocks herd herds".split(" ") },
  { id: "plants", label: "Plants & trees", words: "tree trees vine vines vineyard fig figs olive olives cedar cedars palm palms grass wheat barley corn seed seeds root roots branch branches leaf leaves flower flowers lily lilies thorn thorns thistle thistles grape grapes reed reeds hyssop".split(" ") },
  { id: "colors", label: "Colors", words: "white black red scarlet crimson purple blue green yellow golden".split(" ") },
  { id: "gems", label: "Metals & stones", words: "gold silver brass bronze iron copper lead tin pearl pearls ruby rubies sapphire emerald diamond onyx jasper topaz".split(" ") },
  { id: "sky", label: "Sky & weather", words: "sun moon star stars cloud clouds rain snow hail wind winds storm thunder lightning lightnings rainbow dew frost tempest whirlwind".split(" ") },
  { id: "water", label: "Water & land", words: "sea seas river rivers water waters fountain fountains well wells spring springs mountain mountains hill hills valley valleys wilderness desert rock rocks stone stones sand dust".split(" ") },
];

const near = (tokens, i, words, span = 3) => tokens.slice(Math.max(0, i - span), i + span + 1).some((t) => words.has(t));
const METALS = new Set(["gold", "silver", "brass", "iron", "copper", "tin"]);
const WATER = new Set(["water", "waters", "fountain", "fountains", "dry", "well", "wells"]);
const SOWING = new Set("sow sowed soweth sower sowing sown plant planted planteth ground field fields herb herbs yielding grain mustard corn harvest reap tree trees wheat barley fig vine grass kind".split(" "));
const PALM_TREES =(tokens, i) => tokens[i + 1] !== "of"; // not "the palm(s) of his hand(s)"

/**
 * Nature words that are usually something else ("bear witness", "lead them", "do well"): each is
 * counted only where the context shows the nature sense, and the page says which sense. The rules
 * were checked against every use in the text (see the nature test).
 */
export const SENSES = {
  // "a bear", "the bear": every one is the animal; "bear record", "shall bear" never follow these.
  bear: { note: "the animal, not “bear witness”", test: (t, i) => t[i - 1] === "a" || t[i - 1] === "the" },
  // "sank as lead", "a talent of lead", "the lead is consumed", "tin and iron and lead";
  // not "lead them" nor "take the lead of".
  lead: { note: "the metal, not “lead them”", test: (t, i) => ["as", "of"].includes(t[i - 1]) || (t[i - 1] === "the" && t[i + 1] !== "of") || near(t, i, METALS) },
  // "a well of water", "by the well"; not "do well", "the well advised", "my well beloved".
  well: {
    note: "a well of water, not “do well”",
    test: (t, i) => ["the", "a", "this", "that"].includes(t[i - 1]) && !["advised", "beloved", "doth", "favoured", "pleased", "pleasing", "done", "known", "watered"].includes(t[i + 1]),
  },
  // "a spring of water", "a corrupt spring … fountain"; not "spring up", "next spring".
  spring: { note: "a spring of water, not “spring up” or the season", test: (t, i) => !["up", "forth", "out"].includes(t[i + 1]) && near(t, i, WATER, 4) },
  // Mostly "thy seed" (offspring); counted only where sowing, planting or plants are in view.
  seed: { note: "seed that is sown or planted, not offspring", test: (t, i) => near(t, i, SOWING, 5) },
  seeds: { note: "seeds that are sown or planted", test: (t, i) => near(t, i, SOWING, 5) },
  // "springs of water"; not the bow's springs (1 Ne 16:21).
  springs: { note: "springs of water", test: (t, i) => !near(t, i, new Set(["bow", "bows"]), 6) },
  palm: { note: "the palm tree, not the palm of the hand", test: PALM_TREES },
  palms: { note: "palm branches, not the palms of the hands", test: PALM_TREES },
};

export function nature({ books, verses }) {
  const where = new Map();
  for (const cat of NATURE) for (const w of cat.words) where.set(w, cat.id);
  const counts = new Map(); // word -> { vol: n }
  const senseVerses = new Map(); // word -> verse ids, for words counted in one sense only
  for (const v of verses)
    for (const [i, t] of v.tokens.entries()) {
      if (!where.has(t)) continue;
      const sense = SENSES[t];
      if (sense) {
        if (!sense.test(v.tokens, i)) continue;
        const ids = senseVerses.get(t) ?? [];
        if (ids[ids.length - 1] !== v.id) ids.push(v.id);
        senseVerses.set(t, ids);
      }
      let c = counts.get(t);
      if (!c) counts.set(t, (c = {}));
      const vol = books[v.book].v;
      c[vol] = (c[vol] ?? 0) + 1;
    }
  const volWords = {};
  for (const b of books) volWords[b.v] = (volWords[b.v] ?? 0) + b.words;
  return {
    volWords,
    senses: Object.fromEntries([...senseVerses].map(([w, ids]) => [w, { note: SENSES[w].note, verses: ids }])),
    categories: NATURE.map((cat) => ({
      id: cat.id,
      label: cat.label,
      words: cat.words.filter((w) => counts.has(w)).map((w) => [w, counts.get(w)]).sort((a, b) => sum(b[1]) - sum(a[1])),
    })),
  };
}
const sum = (o) => Object.values(o).reduce((a, n) => a + n, 0);

// ---------------------------------------------------------------------------------------------
/** "I, Nephi" — the voices who name themselves, per book, with their verses. */
/** `people`: names the names module recognized as people (so "I, Woe" and "I, Here" are skipped). */
export function narrators({ books, verses }, people) {
  const NOT = new Set(["Lord", "God", "Behold", "Yea", "Verily", "Therefore", "Now", "And", "Wherefore", "Even", "Thus", "Jehovah", "Am", "Will", "Have", "Say", "Know", "Pray", "Beseech", "Saw", "The", "O", "Jesus", "Christ", "Ah", "Oh", "Alas", "Lo", "Here", "Look", "What", "Whither", "Woe", "Wisdom"]);
  const by = new Map(); // `${book}:${name}` -> [verse ids]
  for (const v of verses)
    for (const m of v.text.matchAll(/\bI,?\s+([A-Z][a-z]+)\b(?![,\s]+(?:and|or)\s+[A-Z])/g)) {
      const name = m[1];
      if (NOT.has(name)) continue;
      const key = `${v.book}:${name}`;
      if (!by.has(key)) by.set(key, []);
      const list = by.get(key);
      if (list[list.length - 1] !== v.id) list.push(v.id);
    }
  const out = [...by].map(([k, ids]) => {
    const [book, name] = k.split(":");
    return { book: Number(book), name, verses: ids };
  });
  // A recognized person, or a name that introduces itself at least three times ("I, Mormon").
  return out.filter((x) => people.has(x.name) || x.verses.length >= 3).sort((a, b) => a.book - b.book || b.verses.length - a.verses.length);
}

// ---------------------------------------------------------------------------------------------
/** Every "thou shalt (not)" / "ye shall (not)" commandment clause, with counts per book. */
export function commandments({ books, verses }) {
  const list = []; // [verse id, negative 0/1, clause]
  const perBook = books.map(() => [0, 0]);
  const re = /\b(thou shalt|ye shall|thou shall)(\s+not)?\s+([^.;:?!]{2,80})/gi;
  for (const v of verses)
    for (const m of v.text.matchAll(re)) {
      const neg = m[2] ? 1 : 0;
      // Keep the clause to its first comma, so it reads as one command.
      const rest = m[3].split(/,\s*(?:and|neither|nor|but|for|that|which|lest)?\s*/i)[0].trim();
      if (!rest || /^(?:be\s+(?:called|cut|delivered|blessed)|surely die|know|see|find|have|receive)\b/i.test(rest) && !neg) continue; // promises, not commands
      perBook[v.book][neg]++;
      list.push([v.id, neg, `${m[1]}${m[2] ?? ""} ${rest}`.replace(/\s+/g, " ")]);
    }
  return { perBook: perBook.map(([pos, neg], i) => ({ i, pos, neg })), list };
}

// ---------------------------------------------------------------------------------------------
/** Set phrases and formulas, counted per book (like the names for Deity). */
export const FORMULAS = [
  ["came-to-pass", "And it came to pass", /\b(?:and|now|but)?\s*it came to pass\b/gi],
  ["thus-saith", "Thus saith the Lord", /\bthus saith the (?:Lord|LORD)\b/gi],
  ["word-came", "The word of the Lord came", /\bthe word of the (?:Lord|LORD) came\b/gi],
  ["i-am-the-lord", "I am the Lord", /\bI am the (?:Lord|LORD)\b/g],
  ["verily", "Verily, verily", /\bverily,? verily\b/gi],
  ["verily-say", "Verily I say unto you", /\bverily,? I say unto (?:you|thee)\b/gi],
  ["behold", "Behold", /\bbehold\b/gi],
  ["woe", "Woe unto", /\bwoe (?:unto|be unto|to)\b/gi],
  ["hearken", "Hearken", /\bhearken\b/gi],
  ["remember", "Remember", /\bremember\b/gi],
  ["amen", "Amen", /\bamen\b/gi],
  ["fear-not", "Fear not", /\bfear not\b/gi],
  ["praise", "Praise the Lord", /\bpraise (?:ye )?the (?:Lord|LORD)\b/gi],
  ["last-days", "Last days / that day", /\b(?:in the last days|in that day)\b/gi],
  ["covenant-people", "Covenant people", /\bcovenant people\b/gi],
  ["plan", "Plan of salvation/redemption", /\bplan of (?:salvation|redemption|happiness|mercy|our God)\b/gi],
];

export function formulas({ books, verses }) {
  const counts = books.map(() => FORMULAS.map(() => 0));
  for (const v of verses) FORMULAS.forEach(([, , re], k) => (counts[v.book][k] += v.text.match(re)?.length ?? 0));
  return { names: FORMULAS.map(([id, label]) => ({ id, label })), books: books.map((b, i) => ({ i, counts: counts[i] })) };
}

// ---------------------------------------------------------------------------------------------
/** Each book's favorite phrases: 3-5 word phrases it repeats that the rest of the scriptures rarely use. */
export function phrases({ books, verses }, isContentWord) {
  const all = new Map(); // phrase -> Map(book -> count)
  for (const v of verses)
    for (let n = 3; n <= 5; n++)
      for (let i = 0; i + n <= v.tokens.length; i++) {
        const words = v.tokens.slice(i, i + n);
        if (!words.some(isContentWord) || !isContentWord(words[n - 1]) && !isContentWord(words[0])) continue;
        const p = words.join(" ");
        let m = all.get(p);
        if (!m) all.set(p, (m = new Map()));
        m.set(v.book, (m.get(v.book) ?? 0) + 1);
      }
  const per = books.map(() => []);
  for (const [p, m] of all) {
    const total = [...m.values()].reduce((a, n) => a + n, 0);
    for (const [book, n] of m) {
      if (n < 3) continue;
      const share = n / total; // how much of the phrase's use is in this book
      if (share < 0.5) continue;
      per[book].push({ p, n, score: n * share * share * (1 + 0.3 * (p.split(" ").length - 3)) });
    }
  }
  return books.map((b, i) => {
    const list = per[i].sort((a, b) => b.score - a.score);
    // Drop a phrase that sits inside a longer kept phrase used nearly as often.
    // Drop a phrase that shares three running words with one already kept ("the reign of the judges" / "reign of the judges over").
    const kept = [];
    const tri = (p) => {
      const w = p.split(" ");
      return new Set(w.slice(0, -2).map((_, i) => w.slice(i, i + 3).join(" ")));
    };
    for (const x of list) {
      const t = tri(x.p);
      if (kept.some((k) => [...tri(k.p)].some((g) => t.has(g)))) continue;
      kept.push(x);
      if (kept.length >= 15) break;
    }
    return { i, phrases: kept.map((k) => [k.p, k.n, all.get(k.p).size]) };
  });
}

// ---------------------------------------------------------------------------------------------
/** Words the Restoration scriptures use that never appear in the Bible, per volume, with uses and books. */
export function newWords({ books, verses }, isContentWord) {
  const bible = new Set();
  const bibleText = [];
  for (const v of verses) if (books[v.book].v === "ot" || books[v.book].v === "nt") {
    for (const t of v.tokens) bible.add(t);
    bibleText.push(v.text.toLowerCase());
  }
  const joined = bibleText.join(" ");
  // Spelling differences aren't new words: labor/labour, show/shew, towards/toward, forever/for ever, organize/organise.
  const spelledInBible = (w) =>
    [w.replace(/or(?=s?$|ed$|ing$|er$|ers$|able$)/, "our"), w.replace(/^show/, "shew"), w.replace(/^towards$/, "toward"), w.replace(/iz/, "is"), w.replace(/ense$/, "ence"), w.replace(/^forever(more)?$/, "")]
      .some((x) => x && x !== w && bible.has(x)) || (/^(any|every|some|no)(thing|one|body|where)$/.test(w) && joined.includes(w.replace(/^(any|every|some|no)/, "$1 "))) || (w === "shown" && bible.has("shewed")) || (w === "forever" && joined.includes("for ever")) || (w === "forevermore" && joined.includes("for evermore"));
  // Names: words mostly written with a capital in the middle of a sentence.
  const caps = new Map();
  for (const v of verses)
    for (const m of v.text.matchAll(/(?<![.?!:;]["'’”]?\s)(?<!^)\b([A-Za-z]+)\b/g)) {
      const w = m[1].toLowerCase();
      const c = caps.get(w) ?? [0, 0];
      c[m[1][0] === m[1][0].toUpperCase() ? 0 : 1]++;
      caps.set(w, c);
    }
  const isName = (w) => {
    const c = caps.get(w);
    return Boolean(c && c[0] > c[1]);
  };
  const out = {};
  for (const vol of ["bofm", "dc", "pgp"]) {
    const counts = new Map();
    for (const v of verses)
      if (books[v.book].v === vol)
        for (const t of v.tokens) {
          if (bible.has(t) || !isContentWord(t) || t.length < 3 || spelledInBible(t)) continue;
          const c = counts.get(t) ?? { n: 0, books: new Set() };
          c.n++;
          c.books.add(v.book);
          counts.set(t, c);
        }
    const vocab = new Set();
    for (const v of verses) if (books[v.book].v === vol) for (const t of v.tokens) vocab.add(t);
    const list = [...counts].filter(([, c]) => c.n >= 2).sort((a, b) => b[1].n - a[1].n);
    const names = list.filter(([w]) => isName(w)), words = list.filter(([w]) => !isName(w));
    const shape = (l) => l.slice(0, 150).map(([w, c]) => [w, c.n, [...c.books]]);
    out[vol] = { vocabulary: vocab.size, notInBible: counts.size, words: shape(words), names: shape(names) };
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
/**
 * Conversations: who speaks to whom. "X said unto Y" (spake, answered, cried, saith, commanded) and
 * "said X unto Y", where X and Y are people (or the Lord). Names are kept apart by volume, like the
 * names network. `people`: names recognized as people.
 */
export function conversations({ books, verses }, people) {
  const LORD = /^(?:the )?(?:Lord|LORD)(?: God| GOD)?$|^God$|^the Lord God$/;
  // Listeners are often groups ("his disciples", "the people", "his brethren").
  const GROUPS = [
    [/^(?:his|the|my) disciples$/i, "the disciples"],
    [/^(?:the|his|my|this) people$/i, "the people"],
    [/^(?:his|my|our|their) brethren$/i, "his brethren"],
    [/^the multitude$/i, "the multitude"],
    [/^the children of Israel$/i, "the children of Israel"],
    [/^the twelve$/i, "the twelve"],
  ];
  const norm = (raw, asListener = false) => {
    const s = raw.replace(/^(?:king|queen|prophet) /i, "").trim();
    if (asListener) for (const [re, label] of GROUPS) if (re.test(s)) return label;
    if (LORD.test(s)) return "The Lord";
    if (s === "Jesus" || s === "Christ") return "Jesus";
    return people.has(s) ? s : null;
  };
  const SPEAKER = String.raw`((?:the )?(?:Lord|LORD)(?: God| GOD)?|God|[A-Z][a-z]+)`;
  const LISTENER = String.raw`((?:the )?(?:Lord|LORD)(?: God| GOD)?|God|(?:his|the|my|our|their|this) (?:disciples|people|brethren|multitude|twelve)|the children of Israel|[A-Z][a-z]+)`;
  const VERB = String.raw`(?:answered and said|said|spake|answered|cried|saith|commanded|called)`;
  const forward = new RegExp(String.raw`\b${SPEAKER},?\s+${VERB}\s+(?:again\s+)?unto\s+${LISTENER}\b`, "g");
  const inverted = new RegExp(String.raw`\b${VERB}\s+${SPEAKER}\s+unto\s+${LISTENER}\b`, "g");
  // Anyone named as speaking, whoever they speak to ("Jesus said unto them", "thus saith the Lord").
  const speaks = new RegExp(String.raw`\b${SPEAKER},?\s+(?:answered and said|said|spake|answered|cried|saith|commanded)\b|\b(?:said|saith|spake|answered)\s+${SPEAKER}\b`, "g");
  const speakers = new Map(); // "speaker|vol" -> verse ids
  const pairs = new Map(); // "speaker|listener|vol" -> verse ids
  for (const v of verses) {
    for (const m of v.text.matchAll(speaks)) {
      const a = norm(m[1] ?? m[2]);
      if (!a) continue;
      const key = `${a}|${a === "The Lord" || a === "Jesus" ? "all" : books[v.book].v}`;
      if (!speakers.has(key)) speakers.set(key, []);
      const list = speakers.get(key);
      if (list[list.length - 1] !== v.id) list.push(v.id);
    }
    const vol = books[v.book].v;
    for (const re of [forward, inverted])
      for (const m of v.text.matchAll(re)) {
        const a = norm(m[1]), b = norm(m[2], true);
        if (!a || !b || a === b) continue;
        // The Lord and Jesus are the same everywhere; people are kept apart by volume.
        const key = `${a}|${b}|${a === "The Lord" && b === "The Lord" ? "all" : vol}`;
        if (!pairs.has(key)) pairs.set(key, []);
        const list = pairs.get(key);
        if (list[list.length - 1] !== v.id) list.push(v.id);
      }
  }
  return {
    speakers: [...speakers]
      .map(([k, ids]) => {
        const [name, vol] = k.split("|");
        return { name, vol, verses: ids };
      })
      .sort((x, y) => y.verses.length - x.verses.length),
    pairs: [...pairs]
      .map(([k, ids]) => {
        const [speaker, listener, vol] = k.split("|");
        return { speaker, listener, vol, verses: ids };
      })
      .sort((x, y) => y.verses.length - x.verses.length),
  };
}
