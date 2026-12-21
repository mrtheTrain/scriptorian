# Hymns: sources and plan (research, December 2026)

**Status:** the first pass is built (see CLAUDE.md, "Hymns"). It uses the 1912 edition of *Sacred Hymns and
Spiritual Songs* (383 of 385 hymns), voted against the 1897, 1891 and 1890 editions, and *Gospel Hymns
Consolidated* (279 hymns; the only clean scan is missing hymns 168-282). Next: find another scan to fill that gap,
then the 1927 *Latter-day Saint Hymns*, which needs a parser for words printed under music.

Goal: a set of hymns cross-referenced to the scriptures. That means which verses a hymn quotes, echoes
or draws on, shown in both directions: a hymn page lists its verses, and the verse panel lists hymns.
LDS hymns come first, plus other Christian hymns when their texts are free to use.

## Copyright rule we apply

- **US public domain**: anything published before 1931 (as of 1 Jan 2026). Works from 1931 to 1963 are
  public domain only if the copyright was not renewed. Skip those unless checked one by one.
- Take each text from a public-domain printing and quote it as printed, like Webster 1828 and Easton.
  **Don't copy from the current hymnbooks or churchofjesuschrist.org.** The 1985 book and
  *Hymns—For Home and Church* carry Intellectual Reserve's copyright on arrangements, revised wordings,
  layout and the scripture index, and many of their hymns are post-1930 originals. Wordings in an old
  printing can differ from today's, so show the source (book and year) with every text.
- Text only: no tunes, scores or audio for now.
- Hymns we can't show (copyrighted) can still be listed by title and number, with a link out.
  Titles and numbers are facts.
- **Don't copy anyone's hymn-to-scripture index.** That includes the hymnbook's, Hymnary.org's
  "Scripture" fields and the Cyber Hymnal's. Compute the links ourselves, as with related verses.

## Sources checked

### LDS (all on Internet Archive)

| Item id | Book | Year | Hymns | Format | Notes |
|---|---|---|---|---|---|
| `latter-day-saint-hymns-1927-a` | *Latter-day Saint Hymns* (Deseret Book) | 1927 | ~409 | words under the music staves | The last official book before the 1948 one, and the closest to today's repertoire. Has "The Spirit of God", "O My Father", "Praise to the Man", "Come, Come, Ye Saints", "Redeemer of Israel" and "We Thank Thee, O God, for a Prophet", each with author and composer. **Hard OCR**: the words are split into syllables ("Je - ho-vah"), and verses 1, 2 and 3 are interleaved line by line between staves. |
| `deseretsundaysch09dese` (BYU) | *Deseret Sunday School Songs* | 1909 | ~295 | words under the staves | The other half of what became the 1948 book (more of the Sunday School and Primary songs). Same hard layout, and its OCR is noisier. |
| `sacredhymnsspiri15unse` | *Sacred Hymns and Spiritual Songs* (words only) | 1887 | 345 | words only | **Clean OCR** ("HYMN 57. (P.M.)", numbered stanzas). Has indexes of first lines and of subjects. No authors printed. The scan comes from the Church History Library, whose metadata claims IRI copyright. The 1887 text is public domain, and an exact scan adds no copyright in the US, but prefer a BYU or other copy of the same book if one exists. |
| `collectionofsacr00adam` | Adams's *Collection of Sacred Hymns* | 1845 | — | words only | Early text. Also a Church History Library scan. |
| `latterdaysaintsp00chur_1` (BYU) | *Latter-day Saints' Psalmody* | 1889 (1902 printing) | 330 | music | Mostly tunes for the hymns in the words-only book. Lower priority. |

Other early books worth adding later: the 1835 Emma Smith hymnal and the 1840 Manchester hymnal (the
first edition of *Sacred Hymns and Spiritual Songs*), and other editions of that book up to 1912.

### General Christian

- **Words-only editions on Internet Archive** (public domain, easiest to OCR):
  *Gospel Hymns Nos. 1 to 6* (Sankey, 1894/95: `hymn1t00sank`, `mnsnos00sank`), *Gospel Hymns and
  Sacred Songs* words only (1875: `ghss1875`) and *Hymns of the Jubilee Harp* words only (1868: `JubHarp`).
  *Hymns Ancient and Modern* has many editions from 1861 to 1924 (e.g. `hymnsancientmode00chur`,
  1866). Its authors died long ago, so it's public domain in the UK too. Together these cover
  the evangelical and Anglican core: Watts, Wesley, Cowper, Newton, Fanny Crosby, translations by
  Neale and Winkworth.
- **Open Hymnal Project** (openhymnal.org; mirror `github.com/mzealey/openhymnal`, which has no
  license file and was last updated in 2017): public-domain scores in ABC notation with the words. Each
  file marks its copyright status. A clean source of words for ~300 well-known hymns, Lutheran-leaning.
  Take only files marked public domain, and still check each one's date.
- **CCEL** (ccel.org): its books are mostly US public domain, but the site allows "personal,
  educational, or non-profit purposes" only and asks for permission to republish. **Don't take its
  texts.** Go to the same hymnals' scans instead.
- **Hymnary.org**: full texts of public-domain hymns, but no published data license. Don't scrape it.
  It's useful by hand to check a hymn's date and author.
- **Project Gutenberg**: mostly books *about* hymns (e.g. *The Story of the Hymns and Tunes*, #18444),
  plus translation collections (*Hymns of the Early Church*, #44039; *Hymns from the Morningland*,
  #29480). Public domain, but not core hymnals. Remove the Gutenberg header and footer if we use any.
- **Wikisource**: has a "Christian hymnals" category. Its transcriptions of public-domain books are public
  domain, but its own editorial material is CC BY-SA, so take only the hymn text.
- An npm package `trinity-hymnal-data` exists with no license, and the *Trinity Hymnal* is a modern
  (copyrighted) compilation. **Don't use it.**

## Proposed pipeline (same pattern as `easton:*`)

1. `npm run hymns:fetch`: download the djvu text, and the page images where needed, for a fixed list
   of Internet Archive items into `data/raw/hymns/<item>/` (not committed).
2. `npm run hymns:build` → `scripts/build-hymns.mjs`:
   - Words-only books: split on hymn headings ("HYMN 57.", "No. 52."), split stanzas on leading numbers,
     and rejoin lines broken by the printer.
   - Music books (1927, 1909): join syllables ("Je - ho-vah" → "Jehovah"). Spread the interleaved
     stanza lines back to verses 1, 2, 3… using the numbered first row of each system. Drop staff noise
     (lines that are mostly symbols). Authors and composers come from the heading line.
   - The text gets the shared OCR repair (`scripts/lib/ocr-repair.mjs`). Don't change it: it belongs to
     the dictionary work. Call it as a library.
   - Combine one hymn printed in several books by its normalized first line. Keep each printing's
     source, and pick the cleanest copy as the main text.
   - Output: `public/hymns/index.json` (id, title, first line, authors, book/year/number) and
     `public/hymns/<id>.json` (stanzas, source, scripture links).
3. Scripture links, computed ourselves. Each link gets a score and a reason, shown as candidates for
   the reader to weigh:
   - **Quotation**: runs of 4+ words shared with a verse ("I know that my Redeemer lives"), using the
     tokenizer in `src/lib/textstats.ts`. Hymns paraphrase, so the 7-word shared-passage threshold is
     too strict.
   - **Allusion**: rare words and two-word phrases scored by idf, the same approach as `related/`.
   - **Meaning**: embed each stanza with the same MiniLM model, then find the nearest verses in
     `verses.i8` (`similarVerses`).
   - Pin facts in tests, e.g. "Redeemer of Israel" → Isaiah, "How Firm a Foundation" → Isaiah 41:10 and
     43:2, "Come, Come, Ye Saints" → D&C 136 (wording to be checked once built).
4. UI: `/hymns` (list and search), `/hymns/:id` (stanzas with linked verses), a "Hymns" section in
   `VersePanel`, and an insight: hymns by the books they draw on, by volume, with Exportable and
   Connections.

## Open questions for the owner

- First pass: the clean 1887 words-only book plus one general words-only hymnal? Or tackle the 1927
  book first, since it has the most familiar repertoire and the authors?
- Show the old wording as printed, even where the current hymnbook differs?
- Any traditions to leave out?
