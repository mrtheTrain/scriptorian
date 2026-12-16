"""Re-OCR Webster's 1828 pages with Tesseract, a few at a time, worst pages first.

The OCR is free and local: Python 3, Pillow, numpy and the Tesseract program (no AI, no keys).
See the guide "Re-scanning Webster's 1828 with Tesseract". Run from the repo root:

  python scripts/ocr/webster_ocr.py rank            # once: score every page of the Archive's OCR
  python scripts/ocr/webster_ocr.py run --batch 20  # OCR the next 20 worst pages; run as often as you like
  python scripts/ocr/webster_ocr.py report          # what's done, and where ours beat the Archive
  python scripts/ocr/webster_ocr.py run --page 01:100 --keep-image   # one page, keep its image to compare
  python scripts/ocr/webster_ocr.py redo --batch 20 # OCR finished pages again after a change to the cut

Optional AI check of the pages still bad after Tesseract (a free Gemini key; see cmd_ai):
  python scripts/ocr/webster_ocr.py flag            # list them
  python scripts/ocr/webster_ocr.py ai --batch 5    # Gemini reads 5; vote.py takes only safe words
  python scripts/ocr/webster_ocr.py export --batch 5   # or: column images to paste into the Gemini app
  python scripts/ocr/webster_ocr.py import          # then merge the replies saved beside them

Everything goes in data/raw/webster1828/pages/ (not committed):
  <vol>/archive/n0100.txt  the Archive's OCR of that page (from its _djvu.xml)
  <vol>/ours/n0100.txt     our OCR of the same page
  <vol>/rank.csv           every page, worst first, by the share of unrecognized words
  <vol>/results.csv        pages we've done: both scores and which is better
  <vol>/ai/n0100.txt       Gemini's raw reading;  merged/n0100.txt the voted text, .log.txt what it took
  <vol>/ai.csv             pages the AI has read: score before and after, words taken and not
Page numbers are the Archive viewer's "n" numbers (n0 = first page shown).
"""
from __future__ import annotations

import argparse
import csv
import http.client
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data" / "raw" / "webster1828"
PAGES = RAW / "pages"
VOLUMES = {"01": "americandictiona01websrich", "02": "americandictiona02websrich"}
# The dictionary proper in each volume ("n" page numbers), as the build uses it: front matter,
# the Additions and the library leaves are left out.
DICT_PAGES = {"01": range(96, 1013), "02": range(8, 952)}
UA = {"User-Agent": "scriptorian-ocr/1.0 (personal study project)"}


# ---------------------------------------------------------------------------------------------
# Scoring: share of words that aren't known English words. The same measure for both texts.

_KNOWN: set[str] | None = None


def known(w: str) -> bool:
    """Is this lowercase word (apostrophes removed) a real word? Allows common endings (-s, -ed, -ing)."""
    global _KNOWN
    if _KNOWN is None:
        _KNOWN = strict_known()
    if w in _KNOWN:
        return True
    stems = [w[:-1], w[:-2], w[:-3], w[:-2] + "e", w[:-3] + "e", w[:-3] + "y", w[:-2] + "y"]
    return any(s in _KNOWN for s in stems if len(s) >= 3)


def score(text: str) -> tuple[int, float]:
    """(words, share unrecognized). Latin-letter words of 3+ letters; capitalized names count too.
    A word split at a line-end hyphen ("hy-/drogen") or at a headword's stress mark (HYDROG'URET)
    counts as one word, so a clean text isn't marked down for its layout."""
    text = re.sub(r"(?<=[A-Za-z])-[ \t]*\n\s*(?=[a-z])", "", text)
    toks = [t.replace("'", "") for t in re.findall(r"[A-Za-z]+(?:'[A-Za-z]+)*", text)]
    toks = [t for t in toks if len(t) >= 3]
    if not toks:
        return 0, 0.0
    bad = sum(1 for t in toks if not known(t.lower()))
    return len(toks), bad / len(toks)


_FREQ: dict[str, int] | None = None


def freq(w: str) -> int:
    """How common a lowercase word (apostrophes removed) is: its uses in the current definitions,
    plus 50 for a headword or scripture form. No endings stripped; 0 = not seen. The vote uses this:
    the current definitions still hold some OCR misreadings ("Encye" for "Encyc"), but far less often
    than the real word."""
    global _FREQ
    if _FREQ is None:
        _FREQ = {}
        for f in (ROOT / "public" / "dictionary").glob("*.json"):
            data = json.loads(f.read_text(encoding="utf-8"))
            if f.name == "forms.json":
                for x in (*data.keys(), *data.values()):
                    _FREQ[x] = _FREQ.get(x, 0) + 50
                continue
            for k, entries in data.items():
                _FREQ[k.lower()] = _FREQ.get(k.lower(), 0) + 50
                for e in entries:
                    for x in re.findall(r"[a-z]+", " ".join(e["p"]).lower()):
                        _FREQ[x] = _FREQ.get(x, 0) + 1
    return _FREQ.get(w, 0)


def strict_known() -> set[str]:
    """Headwords and scripture forms, plus definition words used at least 3 times."""
    counts: dict[str, int] = {}
    heads: set[str] = set()
    for f in (ROOT / "public" / "dictionary").glob("*.json"):
        data = json.loads(f.read_text(encoding="utf-8"))
        if f.name == "forms.json":
            heads.update(data.keys())
            heads.update(data.values())
            continue
        for key, entries in data.items():
            heads.add(key.lower())
            for e in entries:
                for w in re.findall(r"[a-z]+", " ".join(e["p"]).lower()):
                    counts[w] = counts.get(w, 0) + 1
    return heads | {w for w, c in counts.items() if c >= 3}


# ---------------------------------------------------------------------------------------------
# The Archive's OCR, page by page, from its _djvu.xml (about 115 MB a volume, downloaded once).

RETRY_WAITS = (10, 30, 90)  # seconds before each retry of a failed download


def download(url: str, dest: Path) -> None:
    """Download to dest, retrying timeouts, dropped connections and the Archive's busy replies."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(len(RETRY_WAITS) + 1):
        try:
            with urllib.request.urlopen(req, timeout=60) as r, open(tmp, "wb") as f:
                shutil.copyfileobj(r, f)
            tmp.replace(dest)
            return
        except urllib.error.HTTPError as e:
            if e.code != 429 and e.code < 500:
                raise  # a missing page won't appear on retry
            err: Exception = e
        except (OSError, http.client.HTTPException) as e:  # timeouts, resets, cut-off replies
            err = e
        tmp.unlink(missing_ok=True)
        if attempt == len(RETRY_WAITS):
            raise err
        wait = RETRY_WAITS[attempt]
        print(f"  download failed ({err}); retrying in {wait}s...")
        time.sleep(wait)


def archive_pages(vol: str) -> list[str]:
    item = VOLUMES[vol]
    xml = RAW / f"{item}_djvu.xml"
    if not xml.exists():
        print(f"Downloading {xml.name} (about 115 MB, once)...")
        download(f"https://archive.org/download/{item}/{item}_djvu.xml", xml)
    pages: list[str] = []
    for _, el in ET.iterparse(xml, events=("end",)):
        if el.tag != "OBJECT":
            continue
        paras = []
        for p in el.iter("PARAGRAPH"):
            lines = [" ".join((w.text or "") for w in line.iter("WORD")) for line in p.iter("LINE")]
            paras.append("\n".join(lines))
        pages.append("\n\n".join(paras))
        el.clear()
    return pages


def cmd_rank(args) -> None:
    for vol in VOLUMES:
        out = PAGES / vol
        (out / "archive").mkdir(parents=True, exist_ok=True)
        rows = []
        for n, text in enumerate(archive_pages(vol)):
            (out / "archive" / f"n{n:04d}.txt").write_text(text, encoding="utf-8")
            if n in DICT_PAGES[vol]:
                words, bad = score(text)
                rows.append((n, words, bad))
        # Worst first; near-empty pages (plates, blank leaves) last.
        rows.sort(key=lambda r: (r[1] < 300, -r[2]))
        with open(out / "rank.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["page", "words", "unrecognized"])
            for n, words, bad in rows:
                w.writerow([n, words, f"{bad:.4f}"])
        full = [r for r in rows if r[1] >= 300]
        avg = sum(r[2] for r in full) / max(1, len(full))
        print(f"Volume {vol}: {len(rows)} dictionary pages, {len(full)} full pages, average {avg:.1%} unrecognized, "
              f"worst {full[0][2]:.1%} (n{full[0][0]})")


# ---------------------------------------------------------------------------------------------
# Our OCR: page image -> clean grayscale -> three columns cut at the printed rules -> Tesseract.

def tesseract_exe() -> str:
    for c in (os.environ.get("TESSERACT"), shutil.which("tesseract"),
              r"C:\Program Files\Tesseract-OCR\tesseract.exe"):
        if c and Path(c).exists():
            return c
    sys.exit("Tesseract not found. Install it (winget install UB-Mannheim.TesseractOCR) "
             "or set TESSERACT to tesseract.exe.")


def page_image(vol: str, n: int, dest: Path) -> Image.Image:
    if not dest.exists():
        download(f"https://archive.org/download/{VOLUMES[vol]}/page/n{n}.jpg", dest)
    return Image.open(dest)


def _rule_x(rows: np.ndarray, lo: int, hi: int) -> tuple[int, float]:
    """Where in [lo, hi) a printed rule runs down these rows, and how sure (about 0.3+ = a rule).

    A rule is a thin line, often faint and sometimes double, with blank gutter beside it; the
    edge of a column of text is also dark down the page but has text on both sides of it, so
    the side test keeps the cut from landing inside the column (it once clipped column 3's first
    letters on pages whose rule was too faint to win on darkness alone)."""
    faint = (rows < 200).mean(axis=0)
    faint = np.maximum(faint, np.maximum(np.roll(faint, 1), np.roll(faint, -1)))  # a rule may lean a pixel
    dark = (rows < 140).mean(axis=0)
    best, best_x = -9.0, (lo + hi) // 2
    for x in range(max(lo, 19), min(hi, rows.shape[1] - 19)):
        side = min(dark[x + 5: x + 19].mean(), dark[x - 18: x - 4].mean())
        s = float(faint[x] - 3 * side)
        if s > best:
            best, best_x = s, x
    return best_x, best


def _rule_span(rows: np.ndarray, x: int) -> tuple[int, int]:
    """How far a rule found at x reaches left and right (a double rule is two lines ~8 px apart)."""
    faint = (rows < 200).mean(axis=0)
    near = np.arange(max(0, x - 9), min(rows.shape[1], x + 10))
    lines = near[faint[near] >= 0.8 * faint[max(0, x - 1): x + 2].max()]
    return (int(lines.min()) - x, int(lines.max()) - x) if len(lines) else (0, 0)


def column_bounds(gray: np.ndarray) -> list[tuple[np.ndarray, np.ndarray]]:
    """Left and right x of each of the page's three columns, row by row.

    The printed rules between the columns can bow with the page, so each is followed down the
    page in bands rather than cut straight."""
    h, w = gray.shape
    y0, y1 = int(h * 0.06), int(h * 0.97)  # skip the running head ("A B I")
    body = gray[y0:y1]
    ink = np.where((body < 140).mean(axis=0) > 0.01)[0]
    left, right = (int(ink[0]), int(ink[-1])) if len(ink) else (0, w - 1)
    band = 150
    centers = np.arange(y0 + band // 2, y1, band)
    rows = np.arange(h)
    paths = []
    for target in (w / 3, 2 * w / 3):
        lo, hi = int(target - w * 0.08), int(target + w * 0.08)
        xs, spans = [], []
        for c in centers:
            x, sure = _rule_x(gray[c - band // 2: c + band // 2], lo, hi)
            xs.append(x if sure > 0.3 else np.nan)
            if sure > 0.3:
                spans.append(_rule_span(gray[c - band // 2: c + band // 2], x))
        xs = np.array(xs, dtype=float)
        if (~np.isnan(xs)).sum() >= 3:  # a band far from the others caught something else
            xs[np.abs(xs - np.nanmedian(xs)) > 45] = np.nan
        if np.isnan(xs).all():
            xs[:] = _rule_x(body, lo, hi)[0]
            spans = [(0, 0)]
        good = ~np.isnan(xs)
        xs = np.interp(centers, centers[good], xs[good])
        # a band that caught a stray letter stroke instead of the rule: take its neighbors' median
        xs = np.array([np.median(xs[max(0, i - 2): i + 3]) for i in range(len(xs))])
        path = np.interp(rows, centers, xs)
        sp = np.median(np.array(spans), axis=0)
        paths.append((path + sp[0], path + sp[1]))  # the rule's left and right edges
    # 6 px clear of the whole rule; the page's outer text edges get room instead (justified
    # lines end right at the last ink, and trimming there cut their final letters)
    outer_l, outer_r = np.full(h, max(0, left - 10), float), np.full(h, min(w - 1, right + 10), float)
    (a_l, a_r), (b_l, b_r) = paths
    return [(outer_l, a_l - 6), (a_r + 6, b_l - 6), (b_r + 6, outer_r)]


def cut_columns(gray: Image.Image) -> list[Image.Image]:
    """The page's three columns, each cut along the rules and the rest of the page blanked."""
    arr = np.asarray(gray)
    h = arr.shape[0]
    top = int(h * 0.045)
    xs = np.arange(arr.shape[1])
    out = []
    for lo, hi in column_bounds(arr):
        x0, x1 = int(lo.min()), int(np.ceil(hi.max()))
        mask = (xs[None, :] < lo[:, None]) | (xs[None, :] > hi[:, None])
        col = np.where(mask, 255, arr).astype(np.uint8)
        out.append(Image.fromarray(col[top:, x0:x1]))
    return out


def deskew(gray: Image.Image) -> Image.Image:
    """Straighten a tilted scan: the angle that makes the printed column rules sharpest."""
    small = gray.resize((gray.width // 4, gray.height // 4))
    best, best_angle = -1.0, 0.0
    for angle in np.arange(-1.5, 1.51, 0.1):
        arr = np.asarray(small.rotate(angle, resample=Image.BILINEAR, fillcolor=255))
        peak = float(np.sort((arr < 140).mean(axis=0))[-6:].sum())  # the two rules' darkest columns
        if peak > best:
            best, best_angle = peak, float(angle)
    if abs(best_angle) < 0.05:
        return gray
    return gray.rotate(best_angle, resample=Image.BICUBIC, fillcolor=255)


def ocr_page(img: Image.Image, scale: float, psm: int) -> str:
    gray = ImageOps.grayscale(img)
    gray = ImageOps.autocontrast(gray, cutoff=1)
    gray = deskew(gray)
    tess = tesseract_exe()
    out = []
    for col in cut_columns(gray):
        if scale != 1:
            col = col.resize((int(col.width * scale), int(col.height * scale)), Image.LANCZOS)
        r = subprocess.run([tess, "stdin", "stdout", "--psm", str(psm), "-l", "eng"],
                           input=_png(col), capture_output=True, check=True)
        out.append(r.stdout.decode("utf-8", "replace").strip())
    return normalize("\n\n".join(out))


def normalize(text: str) -> str:
    """Match the Archive text's conventions, which the build expects: straight quotes, and the
    accent mark in headwords as an apostrophe (Tesseract reads ABHOR'RED as ABHOR/RED or ABHOR’RED)."""
    text = text.replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    return re.sub(r"(?<=[A-Z])[/'](?:/|')?(?=[A-Z])", "'", text)


def _png(img: Image.Image) -> bytes:
    import io
    b = io.BytesIO()
    img.save(b, format="PNG")
    return b.getvalue()


def done_pages(vol: str) -> dict[int, dict]:
    f = PAGES / vol / "results.csv"
    if not f.exists():
        return {}
    with open(f, encoding="utf-8") as fh:
        return {int(r["page"]): r for r in csv.DictReader(fh)}


def record(vol: str, row: dict) -> None:
    f = PAGES / vol / "results.csv"
    new = not f.exists()
    with open(f, "a", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=["page", "archive", "ours", "better", "date"])
        if new:
            w.writeheader()
        w.writerow(row)


def next_pages(count: int) -> list[tuple[str, int]]:
    todo = []
    for vol in VOLUMES:
        rank = PAGES / vol / "rank.csv"
        if not rank.exists():
            sys.exit("Run `rank` first.")
        done = done_pages(vol)
        with open(rank, encoding="utf-8") as fh:
            for r in csv.DictReader(fh):
                if int(r["words"]) >= 300 and int(r["page"]) not in done:
                    todo.append((float(r["unrecognized"]), vol, int(r["page"])))
    todo.sort(reverse=True)
    return [(v, n) for _, v, n in todo[:count]]


def cmd_run(args) -> None:
    if args.page:
        vol, n = args.page.split(":")
        pages = [(vol.zfill(2), int(n))]
    else:
        pages = next_pages(args.batch)
    failed_in_a_row = 0
    for vol, n in pages:
        base = PAGES / vol
        img_path = base / "images" / f"n{n:04d}.jpg"
        t = time.time()
        try:
            img = page_image(vol, n, img_path)
        except (OSError, http.client.HTTPException) as e:
            # Not recorded, so the next run tries this page again.
            failed_in_a_row += 1
            print(f"vol {vol} n{n:04d}: skipped, couldn't download the page ({e})")
            if failed_in_a_row >= 3:
                sys.exit("Three pages in a row failed to download: the Archive or the network is "
                         "down. Try again later; finished pages are kept.")
            continue
        failed_in_a_row = 0
        text = ocr_page(img, args.scale, args.psm)
        (base / "ours").mkdir(parents=True, exist_ok=True)
        (base / "ours" / f"n{n:04d}.txt").write_text(text, encoding="utf-8")
        archive = (base / "archive" / f"n{n:04d}.txt").read_text(encoding="utf-8")
        _, a = score(archive)
        _, o = score(text)
        better = "ours" if o < a else "archive"
        if not args.page or n not in done_pages(vol):
            record(vol, {"page": n, "archive": f"{a:.4f}", "ours": f"{o:.4f}", "better": better,
                         "date": time.strftime("%Y-%m-%d")})
        if not args.keep_image:
            img_path.unlink(missing_ok=True)
        print(f"vol {vol} n{n:04d}: Archive {a:.1%} unrecognized, ours {o:.1%} -> {better} "
              f"({time.time() - t:.0f}s)")
        time.sleep(1)  # be polite to the Archive


def cmd_redo(args) -> None:
    """OCR finished pages again with the current column cut, worst first, keeping the new text only
    where it scores better; pages Gemini has read are voted again on the new text."""
    todo = []
    for vol in VOLUMES:
        f = PAGES / vol / "redone.txt"
        redone = set(f.read_text(encoding="utf-8").split()) if f.exists() else set()
        for n, r in done_pages(vol).items():
            if str(n) not in redone:
                todo.append((float(r["ours"]), vol, n))
    todo.sort(reverse=True)
    if not todo:
        print("Every finished page has been redone.")
    failed_in_a_row = 0
    for _, vol, n in todo[:args.batch]:
        base = PAGES / vol
        img_path = base / "images" / f"n{n:04d}.jpg"
        try:
            img = page_image(vol, n, img_path)
        except (OSError, http.client.HTTPException) as e:
            failed_in_a_row += 1
            print(f"vol {vol} n{n:04d}: skipped, couldn't download the page ({e})")
            if failed_in_a_row >= 3:
                sys.exit("Three pages in a row failed to download: try again later; finished pages are kept.")
            continue
        failed_in_a_row = 0
        text = ocr_page(img, 1.5, 4)
        img_path.unlink(missing_ok=True)
        rows = done_pages(vol)
        r = rows[n]
        old, (_, new) = float(r["ours"]), score(text)
        if new < old:
            (base / "ours" / f"n{n:04d}.txt").write_text(text, encoding="utf-8")
            r.update(ours=f"{new:.4f}", better="ours" if new < float(r["archive"]) else "archive")
            with open(base / "results.csv", "w", newline="", encoding="utf-8") as fh:
                w = csv.DictWriter(fh, fieldnames=["page", "archive", "ours", "better", "date"])
                w.writeheader()
                w.writerows(rows.values())
        print(f"vol {vol} n{n:04d}: ours {old:.1%} -> {new:.1%} ({'kept' if new < old else 'old text kept'})")
        ai = base / "ai" / f"n{n:04d}.txt"
        if new < old and ai.exists():
            merge_page(vol, n, r, ai.read_text(encoding="utf-8"), replace_row=True)
        with open(base / "redone.txt", "a", encoding="utf-8") as fh:
            fh.write(f"{n}\n")
        time.sleep(1)  # be polite to the Archive


def cmd_report(args) -> None:
    total = ours = 0
    for vol in VOLUMES:
        rows = list(done_pages(vol).values())
        if not rows:
            continue
        won = [r for r in rows if r["better"] == "ours"]
        a = sum(float(r["archive"]) for r in rows) / len(rows)
        o = sum(float(r["ours"]) for r in rows) / len(rows)
        best = [min(float(r["archive"]), float(r["ours"])) for r in rows]
        print(f"Volume {vol}: {len(rows)} pages done, ours better on {len(won)}. "
              f"Unrecognized: Archive {a:.1%}, ours {o:.1%}, best of both {sum(best) / len(best):.1%}")
        total += len(rows)
        ours += len(won)
    print(f"All: {total} pages done, ours better on {ours}.")


def cmd_rescore(args) -> None:
    """Score the saved pages again, after the scoring changes (no downloads, no OCR)."""
    for vol in VOLUMES:
        base = PAGES / vol
        if not (base / "rank.csv").exists():
            sys.exit("Run `rank` first.")
        rows = []
        for n in DICT_PAGES[vol]:
            f = base / "archive" / f"n{n:04d}.txt"
            if f.exists():
                words, bad = score(f.read_text(encoding="utf-8"))
                rows.append((n, words, bad))
        rows.sort(key=lambda r: (r[1] < 300, -r[2]))
        with open(base / "rank.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            w.writerow(["page", "words", "unrecognized"])
            for n, words, bad in rows:
                w.writerow([n, words, f"{bad:.4f}"])
        done = done_pages(vol)
        if done:
            out = []
            for n, r in done.items():
                _, a = score((base / "archive" / f"n{n:04d}.txt").read_text(encoding="utf-8"))
                _, o = score((base / "ours" / f"n{n:04d}.txt").read_text(encoding="utf-8"))
                out.append({"page": n, "archive": f"{a:.4f}", "ours": f"{o:.4f}",
                            "better": "ours" if o < a else "archive", "date": r["date"]})
            with open(base / "results.csv", "w", newline="", encoding="utf-8") as fh:
                w = csv.DictWriter(fh, fieldnames=["page", "archive", "ours", "better", "date"])
                w.writeheader()
                w.writerows(out)
        full = [r for r in rows if r[1] >= 300]
        print(f"Volume {vol}: rescored {len(rows)} pages (average {sum(r[2] for r in full) / len(full):.1%} "
              f"unrecognized) and {len(done)} finished pages.")


# ---------------------------------------------------------------------------------------------
# The AI check: Gemini reads the pages still bad after Tesseract; its words are taken only where
# the vote in vote.py allows. Needs a free Gemini API key (Google AI Studio) in GEMINI_API_KEY or
# in a file .env.ocr at the repo root (GEMINI_API_KEY=...; .env* files are never committed).

AI_PROMPT = """This image is one column of a page from Noah Webster's "An American Dictionary of the English Language" (1828). Transcribe it exactly as printed.

Rules:
- Keep the 1828 spelling exactly, even where it differs from modern spelling (oxyd, not oxide).
- Keep each printed line as its own line, including words split with a hyphen at the end of a line.
- Keep the stress marks in headwords as an apostrophe (HYDROG'URET) and marks over letters as printed.
- Keep Greek and Hebrew in their own letters, as printed.
- Write italic words as *italic*.
- Write the brace that joins two headwords as { at the end of the first line.
- Don't fix, finish, modernize or explain anything. If you can't read a word, write [?] in its place.
- Leave out the running head at the top (large spaced capitals like "H Y D").
- Output only the transcription."""

CHAT_PROMPT = AI_PROMPT.replace(
    "This image is one column of a page",
    "These three images are the three columns, in order, of one page").replace(
    "- Output only the transcription.",
    "- Transcribe each image separately. Before each one write a line of its own: === column 1 ===,\n"
    "  === column 2 ===, === column 3 ===.\n- Output only the transcription.")

DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash")


class QuotaUsedUp(Exception):
    pass


class ColumnRefused(Exception):
    pass


def gemini_key() -> str:
    k = os.environ.get("GEMINI_API_KEY")
    f = ROOT / ".env.ocr"
    if not k and f.exists():
        for line in f.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("GEMINI_API_KEY="):
                k = line.split("=", 1)[1].strip().strip('"')
    if not k:
        sys.exit("No Gemini key. Make a free key at https://aistudio.google.com/apikey and put the line\n"
                 "GEMINI_API_KEY=<your key> in a file named .env.ocr at the repo root.")
    return k


def gemini_read(png: bytes, key: str, model: str) -> str:
    import base64
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    body = json.dumps({
        "contents": [{"parts": [{"text": AI_PROMPT},
                                {"inline_data": {"mime_type": "image/png",
                                                 "data": base64.b64encode(png).decode("ascii")}}]}],
        "generationConfig": {"temperature": 0},
    }).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST",
                                 headers={"Content-Type": "application/json", "x-goog-api-key": key})
    waits = (30, 60, 120)
    for attempt in range(len(waits) + 1):
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                data = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            if e.code == 404:
                sys.exit(f"Gemini doesn't know the model {model!r}. Pass --model (or set GEMINI_MODEL) "
                         f"to one listed at https://ai.google.dev/gemini-api/docs/models")
            if e.code in (400, 401, 403):
                sys.exit(f"Gemini refused the request ({e.code}): {detail}")
            if attempt == len(waits):
                if e.code == 429:
                    raise QuotaUsedUp(detail)
                raise
            print(f"  Gemini busy or over the per-minute limit ({e.code}); waiting {waits[attempt]}s...")
        except (OSError, http.client.HTTPException) as e:
            if attempt == len(waits):
                raise
            print(f"  Gemini request failed ({e}); waiting {waits[attempt]}s...")
        time.sleep(waits[attempt])
    cands = data.get("candidates") or []
    if not cands or cands[0].get("finishReason") not in ("STOP", None):
        reason = cands[0].get("finishReason") if cands else data.get("promptFeedback", {}).get("blockReason")
        raise ColumnRefused(str(reason))
    return "".join(p.get("text", "") for p in cands[0].get("content", {}).get("parts", [])).strip()


def ai_done(vol: str) -> dict[int, dict]:
    f = PAGES / vol / "ai.csv"
    if not f.exists():
        return {}
    with open(f, encoding="utf-8") as fh:
        return {int(r["page"]): r for r in csv.DictReader(fh)}


def flagged(over: float) -> list[tuple[float, str, int]]:
    """Pages Tesseract has done where even the better text is still above `over` unrecognized."""
    out = []
    for vol in VOLUMES:
        skip = set(ai_done(vol)) | exported(vol)
        for n, r in done_pages(vol).items():
            best = min(float(r["archive"]), float(r["ours"]))
            if best > over and n not in skip:
                out.append((best, vol, n))
    return sorted(out, reverse=True)


CHAT = PAGES / "chat"  # column images for reading in the Gemini app, and the replies pasted back


def exported(vol: str) -> set[int]:
    """Pages exported for the Gemini app and not yet imported: API batches leave them alone."""
    return {int(f.name.split("-")[1][1:]) for f in CHAT.glob(f"{vol}-n*-c1.png")} if CHAT.exists() else set()


def column_images(vol: str, n: int) -> list[Image.Image]:
    """The page's three columns, straightened and cut as the OCR saw them."""
    img_path = PAGES / vol / "images" / f"n{n:04d}.jpg"
    img = page_image(vol, n, img_path)
    gray = deskew(ImageOps.autocontrast(ImageOps.grayscale(img), cutoff=1))
    img.close()
    img_path.unlink(missing_ok=True)
    return cut_columns(gray)


def cmd_export(args) -> None:
    """Save the next flagged pages' columns as images, to paste into the Gemini app by hand."""
    CHAT.mkdir(parents=True, exist_ok=True)
    (CHAT / "prompt.txt").write_text(CHAT_PROMPT + "\n", encoding="utf-8")
    pages = [(v, n) for _, v, n in flagged(args.over)[args.skip:args.skip + args.batch]]
    for vol, n in pages:
        try:
            cols = column_images(vol, n)
        except (OSError, http.client.HTTPException) as e:
            print(f"vol {vol} n{n:04d}: skipped, couldn't download the page ({e})")
            continue
        for i, col in enumerate(cols, 1):
            col.save(CHAT / f"{vol}-n{n:04d}-c{i}.png")
        print(f"vol {vol} n{n:04d}: 3 columns saved")
        time.sleep(1)
    print(f"In {CHAT}: for each page, send its three column images (c1, c2, c3, in order) to Gemini\n"
          f"in one message with prompt.txt, and save the whole reply as 01-n0928.txt (the page's name).\n"
          f"Then run `import`.")


def cmd_import(args) -> None:
    """Merge the replies saved from the Gemini app, for pages with all three columns answered."""
    count = 0
    for vol in VOLUMES:
        done = done_pages(vol)
        for n in sorted(exported(vol)):
            names = [CHAT / f"{vol}-n{n:04d}-c{i}" for i in (1, 2, 3)]
            page_reply = CHAT / f"{vol}-n{n:04d}.txt"
            if page_reply.exists():  # one reply for the page, split at the column markers
                reply = re.sub(r"(?m)^\s*```\w*\s*$", "", page_reply.read_text(encoding="utf-8"))  # code fences
                parts = re.split(r"(?im)^\W*column\s*[123]\W*$", reply)
                parts = [p.strip() for p in parts if p.strip()]
                if len(parts) != 3:
                    print(f"vol {vol} n{n:04d}: {page_reply.name} should have three parts, each after a line "
                          f"'=== column 1 ===' (2, 3); found {len(parts)}")
                    continue
                cols = parts
            elif all(f.with_suffix(".txt").exists() for f in names):  # or one reply per column
                cols = [f.with_suffix(".txt").read_text(encoding="utf-8").strip() for f in names]
            else:
                print(f"vol {vol} n{n:04d}: waiting for {page_reply.name}")
                continue
            ai_raw = "\n\n".join(cols)
            (PAGES / vol / "ai").mkdir(parents=True, exist_ok=True)
            (PAGES / vol / "ai" / f"n{n:04d}.txt").write_text(ai_raw, encoding="utf-8")
            merge_page(vol, n, done[n], ai_raw, replace_row=True)
            done_dir = CHAT / "imported"
            done_dir.mkdir(exist_ok=True)
            for f in [*(f.with_suffix(x) for f in names for x in (".png", ".txt")), page_reply]:
                if f.exists():
                    f.replace(done_dir / f.name)
            count += 1
    print(f"Imported {count} pages.")


def cmd_flag(args) -> None:
    pages = flagged(args.over)
    for best, vol, n in pages:
        print(f"vol {vol} n{n:04d}: {best:.1%} unrecognized in the better text")
    print(f"{len(pages)} pages flagged over {args.over:.0%} (not yet read by the AI).")


def cmd_ai(args) -> None:
    key = gemini_key()
    if args.page:
        vol, n = args.page.split(":")
        pages = [(vol.zfill(2), int(n))]
    else:
        pages = [(v, n) for _, v, n in flagged(args.over)[:args.batch]]
    if not pages:
        print("No flagged pages left. Run more Tesseract batches, or lower --over.")
    for vol, n in pages:
        base_dir = PAGES / vol
        r = done_pages(vol).get(n)
        if not r:
            print(f"vol {vol} n{n:04d}: run Tesseract on it first (run --page {vol}:{n})")
            continue
        img_path = base_dir / "images" / f"n{n:04d}.jpg"
        try:
            img = page_image(vol, n, img_path)
        except (OSError, http.client.HTTPException) as e:
            print(f"vol {vol} n{n:04d}: skipped, couldn't download the page ({e})")
            continue
        gray = deskew(ImageOps.autocontrast(ImageOps.grayscale(img), cutoff=1))
        cols = []
        try:
            for i, col in enumerate(cut_columns(gray)):
                png = _png(col)
                try:
                    cols.append(gemini_read(png, key, args.model))
                except ColumnRefused as e:
                    print(f"  column {i + 1}: Gemini gave no text ({e}); that column keeps the OCR")
                    cols.append("")
                time.sleep(args.pause)
        except QuotaUsedUp:
            sys.exit("Gemini's free quota is used up for now (it resets daily). Finished pages are kept.")
        if not args.keep_image:
            img_path.unlink(missing_ok=True)
        ai_raw = "\n\n".join(cols)
        (base_dir / "ai").mkdir(parents=True, exist_ok=True)
        (base_dir / "ai" / f"n{n:04d}.txt").write_text(ai_raw, encoding="utf-8")

        merge_page(vol, n, r, ai_raw, replace_row=bool(args.page))


def merge_page(vol: str, n: int, r: dict, ai_raw: str, replace_row: bool) -> None:
    """Vote Gemini's reading into the better OCR text; write merged/ and its log, and record it."""
    from vote import merge, plain_ai
    base_dir = PAGES / vol
    archive = (base_dir / "archive" / f"n{n:04d}.txt").read_text(encoding="utf-8")
    ours = (base_dir / "ours" / f"n{n:04d}.txt").read_text(encoding="utf-8")
    base, other = (ours, archive) if r["better"] == "ours" else (archive, ours)
    m = merge(base, other, plain_ai(ai_raw), known, freq)
    (base_dir / "merged").mkdir(parents=True, exist_ok=True)
    (base_dir / "merged" / f"n{n:04d}.txt").write_text(m.text, encoding="utf-8")
    log = [f"Page n{n:04d}, volume {vol}. Base: {r['better']} text.", "", "TAKEN FROM THE AI"]
    log += [f"  {b!r} -> {a!r}  ({why})" for b, a, why in m.accepted]
    log += ["", "NOT TAKEN (check these against the page)"]
    log += [f"  {b!r} / AI {a!r}  ({why})" for b, a, why in m.rejected]
    (base_dir / "merged" / f"n{n:04d}.log.txt").write_text("\n".join(log), encoding="utf-8")

    before = min(float(r["archive"]), float(r["ours"]))
    _, after = score(m.text)
    row = {"page": n, "before": f"{before:.4f}", "after": f"{after:.4f}", "taken": len(m.accepted),
           "not_taken": len(m.rejected), "date": time.strftime("%Y-%m-%d")}
    rows = ai_done(vol)
    if n not in rows or replace_row:
        rows[n] = row
        with open(base_dir / "ai.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=["page", "before", "after", "taken", "not_taken", "date"])
            w.writeheader()
            w.writerows(rows.values())
    print(f"vol {vol} n{n:04d}: {before:.1%} -> {after:.1%} unrecognized; "
          f"{len(m.accepted)} words taken from the AI, {len(m.rejected)} not (see merged/n{n:04d}.log.txt)")


def cmd_remerge(args) -> None:
    """Vote again on the saved Gemini readings, after a change to vote.py (no Gemini calls)."""
    count = 0
    for vol in VOLUMES:
        done = done_pages(vol)
        for f in sorted((PAGES / vol / "ai").glob("n*.txt")):
            n = int(f.stem[1:])
            if n in done:
                merge_page(vol, n, done[n], f.read_text(encoding="utf-8"), replace_row=True)
                count += 1
    print(f"Re-merged {count} pages.")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")  # Greek in messages on a Windows console
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("rank", help="score every page of the Archive's OCR (once)").set_defaults(fn=cmd_rank)
    r = sub.add_parser("run", help="OCR the next worst pages")
    r.add_argument("--batch", type=int, default=10, help="how many pages (default 10)")
    r.add_argument("--page", help="one page instead, as VOL:N, e.g. 01:100")
    r.add_argument("--scale", type=float, default=1.5, help="enlarge before OCR (default 1.5)")
    r.add_argument("--psm", type=int, default=4, help="Tesseract page mode (default 4: one column)")
    r.add_argument("--keep-image", action="store_true", help="keep the page image for checking by eye")
    r.set_defaults(fn=cmd_run)
    d = sub.add_parser("redo", help="OCR finished pages again with the current column cut")
    d.add_argument("--batch", type=int, default=20, help="how many pages (default 20)")
    d.set_defaults(fn=cmd_redo)
    sub.add_parser("report", help="progress and results").set_defaults(fn=cmd_report)
    sub.add_parser("rescore", help="score saved pages again after a scoring change").set_defaults(fn=cmd_rescore)
    f = sub.add_parser("flag", help="list pages still bad after Tesseract")
    f.add_argument("--over", type=float, default=0.05, help="unrecognized share to flag (default 0.05)")
    f.set_defaults(fn=cmd_flag)
    a = sub.add_parser("ai", help="have Gemini read the next flagged pages, and vote")
    a.add_argument("--batch", type=int, default=5, help="how many pages (default 5)")
    a.add_argument("--over", type=float, default=0.05, help="unrecognized share to flag (default 0.05)")
    a.add_argument("--page", help="one page instead, as VOL:N, e.g. 01:928")
    a.add_argument("--model", default=DEFAULT_MODEL, help=f"Gemini model (default {DEFAULT_MODEL})")
    a.add_argument("--pause", type=float, default=6, help="seconds between requests (default 6)")
    a.add_argument("--keep-image", action="store_true", help="keep the page image for checking by eye")
    a.set_defaults(fn=cmd_ai)
    e = sub.add_parser("export", help="save flagged pages' columns as images for the Gemini app")
    e.add_argument("--batch", type=int, default=5, help="how many pages (default 5)")
    e.add_argument("--over", type=float, default=0.05, help="unrecognized share to flag (default 0.05)")
    e.add_argument("--skip", type=int, default=0, help="leave the first N flagged pages (to an API batch)")
    e.set_defaults(fn=cmd_export)
    sub.add_parser("import", help="merge replies saved from the Gemini app").set_defaults(fn=cmd_import)
    sub.add_parser("remerge", help="vote again on saved Gemini readings (no Gemini calls)").set_defaults(
        fn=cmd_remerge)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
