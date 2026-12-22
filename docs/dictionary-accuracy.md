# How accurate is the 1828 dictionary?

Webster's 1828 dictionary in this repo was rebuilt from page scans: about 1,860 dense three-column
pages, read by OCR and repaired by code. This test measures the result against the printed page.

**Status: partly checked (62 of 200 paragraphs, 14 of 100 spots), so every figure is provisional.** For the text the
sample was drawn from (`14b4ae3`): 4.1% of words wrong, missing or extra (95% range 1.8% to 7.5%), 47 of 62
paragraphs word-perfect, and 2 of 14 printed entries missing (4% to 40%).

The missing and scrambled entries it turned up led to a dictionary-wide repair of damaged headwords, so scores of
later builds on this sample are flattering. What is still missing is listed in `docs/dictionary-unresolved.md`.

## The pipeline being tested

1. **Read.** Two independent OCR readings of each page (the Internet Archive's, and our own Tesseract
   pass with the columns cut along the printed rules). The one with fewer unrecognized words is kept per page, unless they are close and the other keeps clearly more entries apart. The worst pages
   also get a Gemini reading, which may settle a doubtful word but never add or drop one.
2. **Parse.** Lines become headwords, parts of speech, etymologies and numbered senses. Alphabetical
   order and neighboring entries expose damaged headwords and limit what they can have been.
3. **Repair.** Known misreadings ("tlie") and look-alike letters are corrected; words that recur are left alone.
4. **Measure.** `scripts/measure-dict-errors.mjs` counts unrecognized words after every build.

Step 4 is quick, but it only estimates. It can't see a misreading that makes another real word, and it
counts Webster's own rare words as errors. Hence a test against the scans.

## The test

- **Text:** 200 paragraphs drawn at random from all of them, whatever their quality. A person corrects each
  to match the scan. The score is wrong, missing and extra words over words printed, ignoring case,
  accents and punctuation.
- **Missing entries:** 100 random spots on random pages. The checker types the next headword printed there
  without seeing our data, and the scorer looks it up. Checking our own entries could never find a missing one.
- **Honest ranges:** every figure has a 95% range (whole paragraphs resampled; Wilson's interval for shares).
- **Repeatable:** the sample is fixed by a seed and names the commit it came from. The checked passages can score
  later builds too. Once repairs are tuned on them, a fair figure needs a new sample.

## Running it

Needs `npm run dict:fetch` and the Archive's word positions (`python scripts/ocr/webster_ocr.py rank`), both
kept in `data/raw/`.

```sh
npm run accuracy:check             # http://localhost:4181: scan and text side by side
npm run accuracy:score             # the figures so far
npm run accuracy:score -- --build  # the dictionary as it is now, on the same passages
npm run accuracy:sample -- --name second --seed 1829   # a fresh sample
```

The order is random, so a partly finished check is still a fair, smaller sample. Answers are saved one by one to
`data/accuracy/first.marks.json`; commit it with the results.

## Limits

- The checker starts from our text, so a missed error makes the score look better than it is.
- A spot is likelier to fall in a long entry, so entries that follow long ones are tested slightly more often.
- A spot finds an entry if its headword exists, even when a second entry for the same word was lost.
