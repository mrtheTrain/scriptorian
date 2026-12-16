"""Merge an AI reading of a page into the OCR text, word by word, without letting the AI add words.

The AI (Gemini) reads old print far better than OCR, but it may also "fix" what it reads: modernize a
spelling, finish a word, smooth a line. So its reading never replaces the page. We keep the better OCR
text (the base) with its lines and punctuation, and take an AI word in place of a base word only when:

- the other OCR reads that word the same way as the AI (two readings out of three agree), or
- the base word isn't a known word (OCR junk such as "tlie", "Encye") and the AI word is a known word
  within a letter or two of it, or
- the AI word is Greek or Hebrew, the base word is junk, and they are about the same length.

A real base word is replaced on the AI's word alone only by a far more common word one letter away
("Encye" -> "Encyc"), never by a word of similar standing ("form" -> "from" changes the meaning).
Words only the AI saw are not added, and base words the AI left out are kept. Both go to the review
log instead, with every word that was rejected.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from difflib import SequenceMatcher

# A word: letters of any script, with internal apostrophes (the stress mark in HYDROG'URET).
WORD = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)*")
LATIN = re.compile(r"[A-Za-z]")
MAX_CHUNK = 6  # longer disagreements are usually misalignment, not a misread word


def plain_ai(text: str) -> str:
    """Turn the AI's transcription into the plain conventions of the OCR text the build reads:
    no *italics* marks, straight quotes, and Webster's pronunciation marks dropped from Latin letters
    (HȲDROLOĠ'IꞒAL -> HYDROLOG'ICAL). Greek and Hebrew keep their letters."""
    text = text.replace("*", "")
    text = text.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    # Gemini writes the stress mark in headwords as an accent (UNCONCE´IVABLE); the OCR text has '.
    text = re.sub("[´′ʹˊʼ`]", "'", text)
    # Webster's barred C (a hard c), which Gemini writes as Ꞓ, Є (Cyrillic) or €: plain C.
    for barred, plain in (("Ꞓ", "C"), ("ꞓ", "c"), ("\u0404", "C"), ("\u0454", "c"), ("€", "C")):
        text = text.replace(barred, plain)
    out = []
    for ch in unicodedata.normalize("NFD", text):
        if unicodedata.combining(ch) and out and LATIN.match(out[-1]):
            continue  # a mark over a Latin letter
        out.append(ch)
    return unicodedata.normalize("NFC", "".join(out))


def key(w: str) -> str:
    return w.replace("'", "").lower()


def is_latin(w: str) -> bool:
    return all("a" <= c.lower() <= "z" or c == "'" for c in w)


def is_foreign(w: str) -> bool:
    """Greek, Hebrew or another script throughout: no Latin letters mixed in."""
    return not any("a" <= c.lower() <= "z" for c in w)


def lev(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def close(a: str, b: str) -> bool:
    """Within the kind of slip OCR makes: one letter in a short word, two in a longer one. Never two
    letters fewer than the OCR saw: OCR adds junk letters but doesn't invent real ones, so a shorter
    AI word is more likely a word cut short ("OM'PLAISANT" -> "PLAISANT") than a fix."""
    if len(b) < len(a) and (a.startswith(b) or a.endswith(b)):
        return False  # "ofa" -> "of", "sas" -> "as": the OCR joined two words; the AI kept only one
    return lev(a, b) <= (2 if max(len(a), len(b)) >= 6 else 1) and len(b) >= len(a) - 1


@dataclass
class Merge:
    text: str
    accepted: list[tuple[str, str, str]] = field(default_factory=list)  # (base, ai, why)
    rejected: list[tuple[str, str, str]] = field(default_factory=list)


class Vote:
    """known(w): a real word, allowing endings. freq(w): how common the exact word is (0 = unseen)."""

    def __init__(self, known, freq):
        self.known, self.freq = known, freq

    def real(self, k: str) -> bool:
        return self.freq(k) >= 3

    def ai_ok(self, k: str) -> bool:
        return self.freq(k) > 0 or self.known(k)

    def judge(self, bk: str, ak: str, b: str, a: str, other: str | None) -> str:
        """'+why' to take the AI word, or why not."""
        if bk == ak:
            return "same word"  # case only: keep the base
        if len(bk) < 2 or len(ak) < 2:
            return "single letter; kept"
        if other == ak:
            return "+the other OCR agrees"
        if other == bk:
            return "both OCRs read it this way; kept"  # "ination" (of div-ination), not Greek
        if not is_latin(a):
            if not is_foreign(a):
                return "Latin letters mixed with another script"
            if not self.real(bk) and abs(len(a) - len(b)) <= greek_slack(a):
                return "+Greek or Hebrew in place of junk"
            return "Greek or Hebrew, but the base word is real or a different length"
        if not self.ai_ok(ak):
            return "the AI word isn't a known word"
        if not close(bk, ak):
            return "too different from the base word"
        if self.real(bk):
            if lev(bk, ak) == 1 and self.freq(ak) >= 20 * self.freq(bk):
                return "+a far more common word, one letter from the base"
            return "the base word is a real word"
        return "+a known word, a letter or two from OCR junk"

    def pairable(self, bk: str, ak: str, b: str, a: str) -> bool:
        if not is_latin(a):
            return not is_latin(b) or abs(len(a) - len(b)) <= greek_slack(a)
        return close(bk, ak)


def greek_slack(a: str) -> int:
    """How far OCR junk for a Greek or Hebrew word may differ in length from it ("pote" for μαντεια)."""
    return max(2, len(a) // 2)


def align_chunk(n: int, m: int, ok) -> list[tuple[int, int, int]]:
    """Pair the words of two short runs in order: each AI word j with one base word, or with 2-3
    base words in a row that OCR split ("div ination" -> "divination"). ok(i, k, j) says whether
    base words i..k-1 can stand for AI word j. Returns (i, k, j), covering as many base words as
    possible."""
    best = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(m - 1, -1, -1):
            options = [best[i + 1][j], best[i][j + 1]]
            for k in range(i + 1, min(n, i + 3) + 1):
                if ok(i, k, j):
                    options.append(best[k][j + 1] + (k - i))
            best[i][j] = max(options)
    pairs, i, j = [], 0, 0
    while i < n and j < m:
        for k in range(i + 1, min(n, i + 3) + 1):
            if ok(i, k, j) and best[i][j] == best[k][j + 1] + (k - i):
                pairs.append((i, k, j))
                i, j = k, j + 1
                break
        else:
            if best[i][j] == best[i + 1][j]:
                i += 1
            else:
                j += 1
    return pairs


def merge(base: str, other: str, ai: str, known, freq) -> Merge:
    v = Vote(known, freq)
    bt = list(WORD.finditer(base))
    bk = [key(m.group()) for m in bt]
    ok = [key(m.group()) for m in WORD.finditer(other)]
    am = list(WORD.finditer(ai))
    ak = [key(m.group()) for m in am]

    # Where the other OCR stands on each base word.
    other_at: dict[int, str] = {}
    for op, i1, i2, j1, j2 in SequenceMatcher(None, bk, ok, autojunk=False).get_opcodes():
        if op == "equal" or (op == "replace" and i2 - i1 == j2 - j1):
            for d in range(i2 - i1):
                other_at[i1 + d] = ok[j1 + d]

    result = Merge(base)
    edits: list[tuple[int, int, str]] = []  # (start, end, new text) in base

    def word_for_word(i: int, j: int) -> None:
        b, a = bt[i].group(), am[j].group()
        why = v.judge(bk[i], ak[j], b, a, other_at.get(i))
        if why.startswith("+"):
            edits.append((bt[i].start(), bt[i].end(), a))
            result.accepted.append((b, a, why[1:]))
        elif why != "same word":
            result.rejected.append((b, a, why))

    for op, i1, i2, j1, j2 in SequenceMatcher(None, bk, ak, autojunk=False).get_opcodes():
        if op == "equal":
            continue
        b_words = [m.group() for m in bt[i1:i2]]
        a_words = [m.group() for m in am[j1:j2]]
        if op == "insert":
            result.rejected.append(("", " ".join(a_words), "only the AI saw it"))
            continue
        if op == "delete":
            result.rejected.append((" ".join(b_words), "", "the AI left it out; kept"))
            continue
        if i2 - i1 > MAX_CHUNK or j2 - j1 > MAX_CHUNK:
            result.rejected.append((" ".join(b_words), " ".join(a_words), "too long to match safely"))
            continue
        if i2 - i1 == j2 - j1:
            for d in range(i2 - i1):
                word_for_word(i1 + d, j1 + d)
            continue
        # Split or joined words: "orthe" -> "or the", "HYDROLOG'I AL" -> "HYDROLOG'ICAL".
        b_join, a_join = "".join(bk[i1:i2]), "".join(ak[j1:j2])
        a_keys = ak[j1:j2]
        if (i2 - i1 <= 3 and j2 - j1 <= 3 and close(b_join, a_join)
                and all(is_latin(a) and len(a) >= 2 and v.ai_ok(key(a)) for a in a_words)
                and (not v.real(b_join) or freq(b_join) * 20 <= min(freq(k) for k in a_keys))):
            edits.append((bt[i1].start(), bt[i2 - 1].end(), ai[am[j1].start():am[j2 - 1].end()]))
            result.accepted.append((" ".join(b_words), " ".join(a_words), "words split or joined"))
            continue
        # Otherwise pair what pairs; the rest stays as the base has it.
        def can_pair(i: int, k: int, j: int) -> bool:
            if k - i == 1:
                return v.pairable(bk[i1 + i], ak[j1 + j], b_words[i], a_words[j])
            return is_latin(a_words[j]) and close("".join(bk[i1 + i:i1 + k]), ak[j1 + j])

        pairs = align_chunk(i2 - i1, j2 - j1, can_pair)
        for i, k, j in pairs:
            if k - i == 1:
                word_for_word(i1 + i, j1 + j)
                continue
            run_b = " ".join(b_words[i:k])
            b_join, a_word = "".join(bk[i1 + i:i1 + k]), am[j1 + j].group()
            if b_join == ak[j1 + j] or (v.ai_ok(ak[j1 + j])
                                        and (not v.real(b_join) or freq(b_join) * 20 <= freq(ak[j1 + j]))):
                edits.append((bt[i1 + i].start(), bt[i1 + k - 1].end(), a_word))
                result.accepted.append((run_b, a_word, "words split or joined"))
            else:
                result.rejected.append((run_b, a_word, "split or joined, not confirmed"))
        used_b = {x for i, k, _ in pairs for x in range(i, k)}
        used_a = {j for _, _, j in pairs}
        left_b = [b_words[i] for i in range(len(b_words)) if i not in used_b]
        left_a = [a_words[j] for j in range(len(a_words)) if j not in used_a]
        if left_b or left_a:
            result.rejected.append((" ".join(left_b), " ".join(left_a), "no match; kept"))

    text = base
    for s, e, new in sorted(edits, reverse=True):
        text = text[:s] + new + text[e:]
    result.text = text
    return result
