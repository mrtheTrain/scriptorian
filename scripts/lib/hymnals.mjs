// The hymnals the hymn set is built from. All are public domain in the United States (published
// before 1931) and are read from Internet Archive scans of the printed books. `copies` are scans of
// the same book (or editions with the same numbering); the first is the text we print, the others
// vote on words its OCR misread. Shapes of the output: src/lib/hymns.ts.
export const HYMNALS = [
  {
    id: "lds",
    title: "Sacred Hymns and Spiritual Songs",
    publisher: "The Church of Jesus Christ of Latter-day Saints (Deseret News, Salt Lake City)",
    year: 1912,
    edition: "Twenty-fifth edition",
    tradition: "Latter-day Saint",
    // 1912 (BYU), 1897 (BYU), 1891 (Princeton Theological Seminary), 1890 (BYU)
    copies: ["sacredhymnsspiri00chur_10", "sacredhymnsspiri00chur_9", "sacredhymnssp00chur", "sacredhymnsspiri00chur_8"],
    layout: "lds",
  },
  {
    id: "gh",
    title: "Gospel Hymns Consolidated",
    publisher: "Biglow & Main and John Church & Co. (words edition)",
    year: 1884,
    edition: "Words only; Gospel Hymns Nos. 1-4, duplicates omitted (Ira D. Sankey, P. P. Bliss, James McGranahan, George C. Stebbins)",
    tradition: "American gospel (Moody and Sankey)",
    // The only clean words-only scan (BYU's harr copy is badly cropped). It lacks the pages of hymns
    // 168-282 (it shows pages 17-50 twice instead), so those hymns are missing for now.
    copies: ["gospelhymnsconso00unse"],
    // Other printings of the same hymns, used only to vote on misread words: Gospel Hymns Combined
    // (Nos. 1-3, 1879), Gospel Hymns and Sacred Songs words only (1875, two scans), and the
    // cropped copy of this book.
    voters: ["gospelhymnscombi00blis_0", "gospelhymnssacre00blis_2", "ghss1875", "gospelhymnsconso00harr"],
    layout: "gh",
  },
];
