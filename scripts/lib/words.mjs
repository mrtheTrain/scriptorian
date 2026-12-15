// Word helpers shared by the dictionary build: tokenizing scripture text and finding the
// dictionary headword for an inflected or archaic form ("sleepeth" -> "sleep").

/** Lowercase word tokens in a verse. Keeps inner apostrophes and hyphens ("lord's", "well-pleasing"). */
export function words(text) {
  return (text.toLowerCase().match(/[a-z]+(?:['’-][a-z]+)*/g) ?? []).map((w) => w.replace(/’/g, "'"));
}

const VOWEL = /[aeiouy]/;

// Irregular and archaic forms the suffix rules can't reach. Each lists headwords to try in order.
const IRREGULAR = {
  am: ["be"], art: ["be"], is: ["be"], are: ["be"], was: ["be"], wast: ["be"], were: ["be"], wert: ["be"], been: ["be"], being: ["be"],
  did: ["do"], didst: ["do"], doth: ["do"], dost: ["do"], done: ["do"],
  hath: ["have"], hast: ["have"], had: ["have"], hadst: ["have"],
  spake: ["speak"], spoke: ["speak"], spoken: ["speak"], spakest: ["speak"],
  began: ["begin"], begun: ["begin"], came: ["come"], camest: ["come"], went: ["go"], gone: ["go"], wentest: ["go"],
  saw: ["see"], seen: ["see"], sawest: ["see"], said: ["say"], saith: ["say"], saidst: ["say"],
  gave: ["give"], given: ["give"], gavest: ["give"], took: ["take"], taken: ["take"], tookest: ["take"],
  brought: ["bring"], thought: ["think"], knew: ["know"], known: ["know"], knewest: ["know"], sent: ["send"], made: ["make"],
  madest: ["make"], found: ["find"], told: ["tell"], heard: ["hear"], heardest: ["hear"], slew: ["slay"], slain: ["slay"],
  smote: ["smite"], smitten: ["smite"], arose: ["arise"], arisen: ["arise"], wrought: ["work"], sware: ["swear"], sworn: ["swear"],
  bare: ["bear"], born: ["bear"], borne: ["bear"], ate: ["eat"], eaten: ["eat"], fell: ["fall"], fallen: ["fall"], stood: ["stand"],
  sat: ["sit"], led: ["lead"], fled: ["flee"], fought: ["fight"], left: ["leave"], kept: ["keep"], held: ["hold"], laid: ["lay"],
  lain: ["lie"], men: ["man"], women: ["woman"], children: ["child"], feet: ["foot"], teeth: ["tooth"], oxen: ["ox"],
  brethren: ["brother"], kine: ["cow"], should: ["shall"], shouldest: ["shall"], shalt: ["shall"], would: ["will"],
  wouldest: ["will"], wilt: ["will"], could: ["can"], couldest: ["can"], canst: ["can"], might: ["may"], mightest: ["may"],
  mayest: ["may"], durst: ["dare"], wist: ["wit"], wot: ["wit"], wotteth: ["wit"], those: ["that"], these: ["this"],
  them: ["they"], their: ["they"], theirs: ["they"], him: ["he"], his: ["he"], me: ["i"], my: ["i", "mine"], us: ["we"],
  our: ["we", "ours"], thee: ["thou"], thy: ["thou", "thine"], your: ["you", "ye"], yours: ["you", "ye"], you: ["ye"],
  things: ["thing"], abode: ["abide"], begat: ["beget"], begotten: ["beget"], forsook: ["forsake"], forsaken: ["forsake"],
  rose: ["rise"], risen: ["rise"], shone: ["shine"], spat: ["spit"], strove: ["strive"], drave: ["drive"], driven: ["drive"],
  wrote: ["write"], written: ["write"], chose: ["choose"], chosen: ["choose"], drew: ["draw"], drawn: ["draw"], grew: ["grow"],
  threw: ["throw"], clave: ["cleave"], cloven: ["cleave"], digged: ["dig"], gat: ["get"], gotten: ["get"], hid: ["hide"],
  hidden: ["hide"], lent: ["lend"], lost: ["lose"], meant: ["mean"], met: ["meet"], paid: ["pay"], sold: ["sell"], shod: ["shoe"],
  slept: ["sleep"], spent: ["spend"], stole: ["steal"], stolen: ["steal"], taught: ["teach"], tare: ["tear"], torn: ["tear"],
  trode: ["tread"], trodden: ["tread"], wept: ["weep"], won: ["win"], wore: ["wear"], worn: ["wear"], sought: ["seek"],
  bought: ["buy"], caught: ["catch"], fed: ["feed"], felt: ["feel"], fet: ["fetch"], bound: ["bind"], ground: ["grind"],
};

/**
 * Candidate headwords for a word, most likely first. The caller keeps the first one the
 * dictionary has. Covers KJV/Book of Mormon inflections: -eth, -est, -edst, -ed, -ing, -s, -es,
 * -ies, -ied, -er, -ly, -ness, possessives, and doubled consonants (runneth -> run).
 */
export function lemmaCandidates(word, { strict = false } = {}) {
  const w = word.toLowerCase();
  const out = [w];
  const add = (s) => s.length >= 2 && !out.includes(s) && out.push(s);
  // Object.hasOwn: a plain IRREGULAR[w] lookup finds Object.prototype members ("constructor").
  for (const base of (Object.hasOwn(IRREGULAR, w) ? IRREGULAR[w] : [])) if (!out.includes(base)) out.push(base);

  if (w.endsWith("'s")) return [w, ...lemmaCandidates(w.slice(0, -2)).filter((c) => c !== w)];
  if (w.endsWith("s'")) add(w.slice(0, -1)), add(w.slice(0, -2));
  if (w.includes("-")) w.split("-").forEach((part) => add(part)); // compounds fall back to their parts last

  // Strip a suffix, then try the stem as is, with a silent e, with a doubled consonant undone, and y for i.
  const stems = (stem) => {
    add(stem);
    add(stem + "e");
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) add(stem.slice(0, -1));
    if (stem.endsWith("i")) add(stem.slice(0, -1) + "y");
  };

  // `strict` (for telling real words from OCR damage) leaves out the loose "-st"/"-th" endings
  // and very short stems, which make almost any garbled word look like an inflection ("tirst" = "tire" + "st").
  const suffixes = ["edst", "eth", "est", "ing", "ed", "ieth", "iest", "ies", "ied", "es", "s", "er", "ly", "ness", ...(strict ? [] : ["st", "th"])];
  for (const suffix of suffixes) {
    if (w.length > suffix.length + 1 && w.endsWith(suffix)) {
      const stem = w.slice(0, -suffix.length);
      if (!VOWEL.test(stem) || (strict && stem.length < 3)) continue;
      if (suffix.startsWith("ie")) add(stem + "y");
      if (suffix === "ly") add(stem + "le"); // simply -> simple
      stems(stem);
    }
  }
  return out;
}

/**
 * Common English words the 1828 text uses often but whose own entries were lost in the scan
 * ("spe cies", "col umn" could not be rejoined without them). Checked by hand from the most frequent
 * non-headwords in the OCR; names of authorities, abbreviations and misreadings left out. Not
 * "position", "pear", "artificial" or "political": knowing them keeps "dis position", "ap pear",
 * "in artificial" split.
 */
export const LOST_HEADWORDS = `species ideas seamen expression material anatomy proposition geometry
pressure poem column metallic stage surgery intellect yellowish tumor rhetoric movable writers
substitute moves oxygen defendant pronunciation synonymous fortification useless mineralogy engine
failure expose education surrender elegance superiority vigorous improvement dialect uniform specific
equator extraneous confinement legislative official recovery vicious aversion hydrogen genera pungent
mechanical orange transitive rapidity submission preposition patron university exhibition assemblage
superficial suspicion triangle guardian features sluggish plum plaintiff exclamation pious apparatus
park rustic destructive ridicule hemp universe handsome uncommon gratitude survey dependence impel
oily`.split(/\s+/);
