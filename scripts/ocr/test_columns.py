"""Tests for the column cut (python -m unittest discover scripts/ocr)."""
import unittest

import numpy as np

from webster_ocr import column_bounds


def page(rule2, faint2=False, w=1200, h=1600):
    """A white page of three columns of 'text' lines; rule2(y) gives the second rule's x."""
    rng = np.random.default_rng(1)
    a = np.full((h, w), 255, np.uint8)
    for y in range(120, h - 60, 40):  # text lines 22 px tall, words of random width
        for x0, x1 in ((40, 385), (415, int(rule2(y)) - 12), (int(rule2(y)) + 12, w - 40)):
            x = x0
            while x < x1:
                ww = int(rng.integers(20, 70))
                a[y:y + 22, x:min(x + ww, x1):3] = 30  # strokes, not solid blocks
                x += ww + 10
        a[y:y + 22, int(rule2(y)) + 12:int(rule2(y)) + 16] = 20  # every line starts with a stem
    a[100:h - 40, 399:401] = 40
    for y in range(100, h - 40):
        x = int(rule2(y))
        a[y, x - 5:x - 3] = a[y, x + 3:x + 5] = 175 if faint2 else 40  # a double rule
    return a


class ColumnCut(unittest.TestCase):
    def check(self, a, rule2):
        (_, r1), (l2, r2), (l3, _) = column_bounds(a)
        for y in (300, 800, 1400):
            self.assertAlmostEqual(r1[y] + 6, 400, delta=6)
            self.assertAlmostEqual(r2[y] + 6, rule2(y), delta=8)
            self.assertLess(l3[y], rule2(y) + 12, "column 3 would lose its first letters")

    def test_faint_rule_beside_a_column_of_stems(self):
        rule2 = lambda y: 800
        self.check(page(rule2, faint2=True), rule2)

    def test_rule_that_bows_with_the_page(self):
        rule2 = lambda y: 790 + 25 * (y / 1600)
        self.check(page(rule2), rule2)

    def test_outer_edges_keep_the_last_letters(self):
        a = page(lambda y: 800)
        (l1, _), _, (_, r3) = column_bounds(a)
        ink = np.where((a < 140).any(axis=0))[0]
        self.assertLessEqual(l1[500], ink[0])
        self.assertGreaterEqual(r3[500], ink[-1])


if __name__ == "__main__":
    unittest.main()
