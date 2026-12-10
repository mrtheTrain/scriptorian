// Builds the Insights data from public/scriptures/ (run after `npm run data:build`), into public/insights/:
//   deity.json        names and titles for Deity, counted per book
//   questions/<vol>.json   every question asked, with its verse
//   unique.json       words found in only one book, and each book's one-time words
//   themes.json       theme word families per 10,000 words, per book (src/lib/themes.ts)
//   quotations.json   long passages two books share word for word, and totals per pair of books
//   chiasmus.json     mirrored-wording candidates, within a verse and across verses
//   timeline.json     every dated verse in the Book of Mormon, on one axis (years since Lehi left Jerusalem)
//   names.json        people, places and peoples with the verses they're in, and family links
//   money.json        weights, coins and the Nephite measures of Alma 11, and the equivalences the text states
// Verse ids are positions in public/stats/layout.json. Shapes must match src/lib/insights.ts.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isContentWord } from "../src/lib/textstats.ts";
import { loadCorpus } from "./insights/corpus.mjs";
import { deity, questions, themes, unique } from "./insights/simple.mjs";
import { timeline } from "./insights/timeline.mjs";
import { quotations } from "./insights/quotations.mjs";
import { chiasmus } from "./insights/chiasmus.mjs";
import { names } from "./insights/names.mjs";
import { money } from "./insights/money.mjs";
import { commandments, conversations, fingerprints, formulas, narrators, nature, newWords, numbers, phrases } from "./insights/more.mjs";

const OUT = "public/insights";
const t0 = Date.now();
const time = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const write = async (path, data) => {
  await mkdir(join(OUT, path, ".."), { recursive: true });
  await writeFile(join(OUT, path), JSON.stringify(data));
};

const corpus = await loadCorpus();
const { books, verses } = corpus;
const ref = (id) => `${books[verses[id].book].t} ${verses[id].chapter}:${verses[id].verse}`;
console.log(`${verses.length.toLocaleString()} verses (${time()})`);
await rm(OUT, { recursive: true, force: true });

const d = deity(corpus);
await write("deity.json", d);
console.log(`deity: ${d.names.map((n, k) => `${n.label} ${d.books.reduce((s, b) => s + b.counts[k], 0)}`).join(", ")}`);

const q = questions(corpus);
for (const vol of corpus.library.volumes) await write(`questions/${vol.id}.json`, q.list.filter(([id]) => books[verses[id].book].v === vol.id));
await write("questions/summary.json", { total: q.total, byBook: q.byBook });
console.log(`questions: ${q.total.toLocaleString()}`);

const u = unique(corpus, isContentWord);
await write("unique.json", u);
const th = themes(corpus);
await write("themes.json", th);
console.log(`unique words and themes (${time()})`);

const tl = timeline(corpus);
await write("timeline.json", tl);
console.log(`timeline: ${tl.events.length} dated verses, years ${Math.min(...tl.events.map((e) => e[3]))}–${Math.max(...tl.events.map((e) => e[3]))} after Lehi left Jerusalem (${time()})`);
if (process.env.SHOW_TIMELINE) for (const e of tl.events) console.log(`  ${ref(e[0])}: ${e[1]} ${e[2]} → ${e[3]}`);

const qu = quotations(corpus);
await write("quotations.json", qu);
console.log(`quotations: ${qu.total.toLocaleString()} shared passages across ${qu.pairs.length} pairs of books (${time()})`);
for (const p of qu.passages.slice(0, 8)) console.log(`  ${p[4]} words: ${ref(p[0])} ↔ ${ref(p[2])}`);

const ch = chiasmus(corpus, isContentWord);
await write("chiasmus.json", ch);
console.log(`chiasmus: ${ch.small.length} within verses, ${ch.big.length} across verses (${time()})`);
for (const c of ch.big.slice(0, 8)) console.log(`  ${books[c[0]].t} ${c[1]}: ${c[2].length} levels, ${ref(c[2][0][0])}–${ref(c[2][0][1])} (${c[2].map((p) => p[2]).join(" ")})`);
for (const c of ch.small.slice(0, 5)) console.log(`  ${ref(c[0])}${c[1] > 1 ? "+" : ""}: ${c[2].join(" ")}`);

const nm = names(corpus);
await write("names.json", nm);
const kinds = nm.nodes.reduce((m, n) => ((m[n[1]] = (m[n[1]] ?? 0) + 1), m), {});
console.log(`names: ${nm.nodes.length} (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(", ")}), ${nm.family.length} family links (${time()})`);
for (const kind of ["person", "place", "people"])
  console.log(`  top ${kind}: ${nm.nodes.filter((n) => n[1] === kind).slice(0, 25).map((n) => `${n[0]}${n[2] !== "all" ? `/${n[2]}` : ""} ${n[3].length}`).join(", ")}`);

// ---- The second set ----
await write("fingerprints.json", fingerprints(corpus));
const nums = numbers(corpus);
await write("numbers.json", nums);
console.log(`numbers: ${nums.slice(0, 12).map((x) => `${x.value}×${x.n}`).join(", ")}`);
await write("nature.json", nature(corpus));
const people = new Set(nm.nodes.filter((n) => n[1] === "person").map((n) => n[0].replace(/ \(.*$/, "").replace(/^(?:King|Captain) /, "")));
const nar = narrators(corpus, people);
await write("narrators.json", nar);
console.log(`narrators: ${nar.filter((x) => x.verses.length >= 5).map((x) => `${books[x.book].t}: ${x.name} ${x.verses.length}`).slice(0, 25).join("; ")}`);
const cm = commandments(corpus);
await write("commandments.json", cm);
console.log(`commandments: ${cm.list.length} clauses, ${cm.list.filter((c) => c[1]).length} negative; e.g. ${cm.list.filter((c) => c[1]).slice(0, 6).map((c) => c[2]).join(" | ")}`);
await write("formulas.json", formulas(corpus));
const ph = phrases(corpus, isContentWord);
await write("phrases.json", ph);
for (const b of ["alma", "isa", "ezek", "matt", "dc", "moses"]) {
  const k = books.findIndex((x) => x.b === b);
  console.log(`  phrases ${books[k].t}: ${ph[k].phrases.slice(0, 6).map((p) => `"${p[0]}" ${p[1]}`).join(", ")}`);
}
const nw = newWords(corpus, isContentWord);
await write("newwords.json", nw);
for (const [vol, x] of Object.entries(nw)) console.log(`  not in the Bible, ${vol}: ${x.notInBible} of ${x.vocabulary} words, words ${x.words.slice(0, 14).map((w) => w[0]).join(", ")}; names ${x.names.slice(0, 6).map((w) => w[0]).join(", ")}`);
const conv = conversations(corpus, people);
await write("conversations.json", conv);
console.log(`conversations: ${conv.speakers.length} speakers, top ${conv.speakers.slice(0, 10).map((x) => `${x.name} (${x.vol}) ${x.verses.length}`).join(", ")}; ${conv.pairs.length} pairs; top: ${conv.pairs.slice(0, 8).map((c) => `${c.speaker}→${c.listener} (${c.vol}) ${c.verses.length}`).join(", ")}`);
console.log(`second set done (${time()})`);

const mo = money(corpus);
await write("money.json", mo);
console.log(`money: ${mo.categories.flatMap((c) => c.terms).map((t) => `${t.term} ${Object.values(t.byVol).reduce((a, n) => a + n, 0)}`).join(", ")}`);
for (const e of mo.equivalences.filter((x) => x.result)) console.log(`  ${e.title}: ${JSON.stringify(e.result)}`);
console.log(`  Alma 11: ${mo.alma11.map((x) => `${x.unit}=${x.senines}`).join(" ")}`);
