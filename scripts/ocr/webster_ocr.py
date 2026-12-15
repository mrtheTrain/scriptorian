"""Re-OCR Webster's 1828 pages with Tesseract, a few at a time, worst pages first.

Free and local: needs Python 3, Pillow, numpy and the Tesseract program (no AI, no keys).
See the guide "Re-scanning Webster's 1828 with Tesseract". Run from the repo root:

  python scripts/ocr/webster_ocr.py rank            # once: score every page of the Archive's OCR
  python scripts/ocr/webster_ocr.py run --batch 20  # OCR the next 20 worst pages; run as often as you like
  python scripts/ocr/webster_ocr.py report          # what's done, and where ours beat the Archive
  python scripts/ocr/webster_ocr.py run --page 01:100 --keep-image   # one page, keep its image to compare

Everything goes in data/raw/webster1828/pages/ (not committed):
  <vol>/archive/n0100.txt  the Archive's OCR of that page (from its _djvu.xml)
  <vol>/ours/n0100.txt     our OCR of the same page
  <vol>/rank.csv           every page, worst first, by the share of unrecognized words
  <vol>/results.csv        pages we've done: both scores and which is better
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


def score(text: str) -> tuple[int, float]:
    """(words, share unrecognized). Words of 3+ letters only; capitalized names count too."""
    global _KNOWN
    if _KNOWN is None:
        _KNOWN = strict_known()
    toks = re.findall(r"[A-Za-z]{3,}", text)
    if not toks:
        return 0, 0.0
    bad = 0
    for t in toks:
        w = t.lower()
        if w in _KNOWN:
            continue
        stems = [w[:-1], w[:-2], w[:-3], w[:-2] + "e", w[:-3] + "e", w[:-3] + "y", w[:-2] + "y"]
        if any(s in _KNOWN for s in stems if len(s) >= 3):
            continue
        bad += 1
    return len(toks), bad / len(toks)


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


def columns(gray: np.ndarray) -> list[tuple[int, int]]:
    """Left/right x of each text column. The pages have three columns with printed rules between."""
    h, w = gray.shape
    body = gray[int(h * 0.06): int(h * 0.97)]  # skip the running head ("A B I")
    dark = (body < 140).mean(axis=0)  # share of dark pixels down each pixel column
    cuts = []
    for target in (w / 3, 2 * w / 3):
        lo, hi = int(target - w * 0.08), int(target + w * 0.08)
        x = lo + int(np.argmax(dark[lo:hi]))
        if dark[x] < 0.25:  # no printed rule found: use the emptiest gap instead
            x = lo + int(np.argmin(np.convolve(dark[lo:hi], np.ones(15) / 15, mode="same")))
        cuts.append(x)
    ink = np.where(dark > 0.01)[0]
    left, right = (int(ink[0]), int(ink[-1])) if len(ink) else (0, w)
    edges = [left, *cuts, right]
    return [(edges[i] + (6 if i else 0), edges[i + 1] - 6) for i in range(3)]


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
    arr = np.asarray(gray)
    h = arr.shape[0]
    tess = tesseract_exe()
    out = []
    for x0, x1 in columns(arr):
        col = gray.crop((x0, int(h * 0.045), x1, h))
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


def main() -> None:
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
    sub.add_parser("report", help="progress and results").set_defaults(fn=cmd_report)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
