"""Tests for the AI vote: python -m unittest discover scripts/ocr (no network, no key)."""
import unittest

from vote import merge, plain_ai  # noqa: F401

FREQ = {"the": 5000, "or": 3000, "from": 4000, "form": 800, "encyc": 4000, "encye": 30,
        "hydrogen": 60, "crystals": 40, "water": 900, "and": 9000, "a": 9000, "to": 9000}


def freq(w):
    return FREQ.get(w, 0)


def known(w):
    return w in FREQ


def run(base, ai, other=""):
    return merge(base, other, plain_ai(ai), known, freq)


class VoteTest(unittest.TestCase):
    def test_fixes_ocr_junk(self):
        self.assertEqual(run("compound of bydrogen.", "compound of hydrogen.").text, "compound of hydrogen.")

    def test_greek_replaces_junk(self):
        self.assertEqual(run("[Gr. vdep, water", "[Gr. υδωρ, water").text, "[Gr. υδωρ, water")

    def test_keeps_a_real_word(self):
        # "form" -> "from" would change the meaning: only taken when the other OCR agrees
        self.assertEqual(run("in the form of", "in the from of").text, "in the form of")
        self.assertEqual(run("in the form of", "in the from of", other="in the from of").text, "in the from of")

    def test_far_more_common_spelling(self):
        self.assertEqual(run("the Romans. Encye.", "the Romans. *Encyc.*").text, "the Romans. Encyc.")

    def test_never_adds_words(self):
        r = run("water and", "water and wine and")
        self.assertEqual(r.text, "water and")
        self.assertTrue(any(why == "only the AI saw it" for _, _, why in r.rejected))

    def test_never_drops_words(self):
        self.assertEqual(run("water and crystals", "water crystals").text, "water and crystals")

    def test_unknown_ai_word_rejected(self):
        self.assertEqual(run("the zqx stone", "the zqv stone").text, "the zqx stone")

    def test_joined_words(self):
        self.assertEqual(run("measuring, orthe gravity", "measuring, or the gravity").text,
                         "measuring, or the gravity")

    def test_keeps_base_lines_and_punctuation(self):
        self.assertEqual(run("of hy-\ndrogen ;", "of hy- drogen;").text, "of hy-\ndrogen ;")

    def test_never_cuts_a_word_short(self):
        FREQ.update({"plaisant": 5, "of": 9000, "as": 9000})
        self.assertEqual(run("UN OM'PLAISANT, a.", "UN PLAISANT, a.").text, "UN OM'PLAISANT, a.")
        self.assertEqual(run("one ofa kind", "one of kind").text, "one ofa kind")  # "of a", not "of"

    def test_two_ocrs_outvote_the_ai(self):
        base = "prediction of div-\nination. Encyc."
        self.assertEqual(run(base, "prediction of div-\nμαντεια. Encyc.", other=base).text, base)

    def test_split_word_and_greek_in_one_run(self):
        FREQ.update({"man": 900, "divination": 40, "pote": 0})
        r = run("man, and pote, div ination.", "man, and μαντεια, divination.")
        self.assertEqual(r.text, "man, and μαντεια, divination.")

    def test_barred_c_as_cyrillic(self):
        self.assertEqual(plain_ai("UN\u0404LOUD'ED"), "UNCLOUD'ED")
        FREQ.update({"uncloud": 0})
        self.assertEqual(merge("LOUD'ED, a.", "", "UN\u0404LOUD'ED, a.", known, freq).text, "LOUD'ED, a.")

    def test_accent_as_stress_mark(self):
        self.assertEqual(plain_ai("UNCONCE\u00b4IVABLE"), "UNCONCE'IVABLE")

    def test_plain_ai(self):
        self.assertEqual(plain_ai("HȲDROLOĠ'IꞒAL, *a.* “so”"), "HYDROLOG'ICAL, a. \"so\"")
        self.assertEqual(plain_ai("Gr. ὕδωρ"), "Gr. ὕδωρ")  # Greek keeps its marks


if __name__ == "__main__":
    unittest.main()
