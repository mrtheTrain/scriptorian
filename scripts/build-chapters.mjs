// What the insights know about each chapter, for "In this chapter" in the reader. Reads the finished insight and
// dictionary data, so run it after `npm run insights:build` and `npm run dict:build`. Writes
// public/chapters/<volume>/<book>.json, one entry per chapter (shapes in src/lib/chapterInsights.ts).
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chapters } from "./insights/chapters.mjs";
import { loadCorpus } from "./insights/corpus.mjs";

const OUT = "public/chapters";
const read = async (path) => JSON.parse(await readFile(join("public", path), "utf8"));

const corpus = await loadCorpus();
const dictionary = {};
for (const f of await readdir("public/dictionary")) if (f !== "forms.json") Object.assign(dictionary, await read(`dictionary/${f}`));
const { books, webster } = chapters(corpus, {
  names: await read("insights/names.json"),
  questions: (await Promise.all(corpus.library.volumes.map((v) => read(`insights/questions/${v.id}.json`)))).flat(),
  passages: (await read("insights/quotations.json")).passages,
  chiasmus: await read("insights/chiasmus.json"),
  dictionary,
  forms: await read("dictionary/forms.json"),
});

await rm(OUT, { recursive: true, force: true });
let size = 0;
for (const [i, b] of corpus.books.entries()) {
  const json = JSON.stringify(books[i]);
  await mkdir(join(OUT, b.v), { recursive: true });
  await writeFile(join(OUT, b.v, `${b.b}.json`), json);
  size += json.length;
}
const all = books.flat();
const have = (field) => all.filter((c) => c[field]).length;
console.log(`${all.length} chapters, ${(size / 1e6).toFixed(1)} MB; with names ${have("names")}, questions ${have("questions")}, shared passages ${have("shared")}, mirrored wording ${all.filter((c) => c.mirrors || c.mirrored).length}, Webster ${have("webster")}, nothing ${all.filter((c) => !Object.keys(c).length).length}`);
console.log(`Webster: ${webster.kept.toLocaleString()} of ${webster.cited.toLocaleString()} citations matched to verses`);
if (process.env.SHOW) {
  const [vol, book, chapter] = process.env.SHOW.split("/");
  console.log(JSON.stringify(books[corpus.books.findIndex((b) => b.v === vol && b.b === book)][chapter - 1], null, 1));
}
