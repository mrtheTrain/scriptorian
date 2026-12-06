// The five volumes of the Standard Works, in reading order.
// `file` is the source file name in bcbooks/scriptures-json (public domain).
export const VOLUMES = [
  { id: "ot", title: "Old Testament", file: "old-testament.json", chapterLabel: "Chapter" },
  { id: "nt", title: "New Testament", file: "new-testament.json", chapterLabel: "Chapter" },
  { id: "bofm", title: "Book of Mormon", file: "book-of-mormon.json", chapterLabel: "Chapter" },
  { id: "dc", title: "Doctrine and Covenants", file: "doctrine-and-covenants.json", chapterLabel: "Section" },
  { id: "pgp", title: "Pearl of Great Price", file: "pearl-of-great-price.json", chapterLabel: "Chapter" },
];

export const SOURCE_BASE = "https://raw.githubusercontent.com/bcbooks/scriptures-json/master/";
export const RAW_DIR = "data/raw";
export const OUT_DIR = "public/scriptures";
