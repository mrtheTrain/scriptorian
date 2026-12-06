// Turns data/raw/*.json (bcbooks/scriptures-json) into the app's static files:
//   public/scriptures/index.json              volumes -> books -> chapter counts
//   public/scriptures/<volume>/<book>.json    { volume, id, title, chapters: [{ n, verses: [text] }] }
// The shapes must match src/lib/scriptures.ts.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { OUT_DIR, RAW_DIR, VOLUMES } from "./volumes.mjs";

const slugify = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Verses in source order, checking they run 1..n with no gaps. */
function verses(list, where) {
  return list.map((v, i) => {
    if (v.verse !== i + 1) throw new Error(`${where}: expected verse ${i + 1}, found ${v.verse}`);
    return v.text.trim();
  });
}

function chapters(list, numberKey, where) {
  return list.map((c, i) => {
    const n = c[numberKey];
    if (n !== i + 1) throw new Error(`${where}: expected ${numberKey} ${i + 1}, found ${n}`);
    return { n, verses: verses(c.verses, `${where} ${n}`) };
  });
}

await rm(OUT_DIR, { recursive: true, force: true });
const index = { volumes: [] };
let verseTotal = 0;

for (const vol of VOLUMES) {
  const raw = JSON.parse(await readFile(join(RAW_DIR, vol.file), "utf8"));
  const books = [];

  if (Array.isArray(raw.books)) {
    for (const b of raw.books) {
      books.push({ id: b.lds_slug || slugify(b.book), title: b.book, chapters: chapters(b.chapters, "chapter", b.book) });
    }
  } else if (Array.isArray(raw.sections)) {
    // Doctrine and Covenants: one book whose "chapters" are sections.
    books.push({ id: vol.id, title: vol.title, chapters: chapters(raw.sections, "section", vol.title) });
  } else {
    throw new Error(`${vol.file}: expected "books" or "sections"`);
  }

  await mkdir(join(OUT_DIR, vol.id), { recursive: true });
  const ids = new Set();
  for (const b of books) {
    if (ids.has(b.id)) throw new Error(`${vol.id}: duplicate book id ${b.id}`);
    ids.add(b.id);
    await writeFile(join(OUT_DIR, vol.id, `${b.id}.json`), JSON.stringify({ volume: vol.id, ...b }));
    verseTotal += b.chapters.reduce((sum, c) => sum + c.verses.length, 0);
  }

  index.volumes.push({
    id: vol.id,
    title: vol.title,
    chapterLabel: vol.chapterLabel,
    books: books.map((b) => ({ id: b.id, title: b.title, chapters: b.chapters.length })),
  });
  console.log(`${vol.title}: ${books.length} books`);
}

await writeFile(join(OUT_DIR, "index.json"), JSON.stringify(index));
console.log(`${verseTotal.toLocaleString()} verses written to ${OUT_DIR}/`);
