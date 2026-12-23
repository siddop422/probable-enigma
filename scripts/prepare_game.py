#!/usr/bin/env python3
"""Rebuild the original compressed game source and prepare local web assets."""
from pathlib import Path
import base64
import hashlib
import lzma
import shutil

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "source"
DIRECT_ARCHIVE = SOURCE / "deep_debt.html.xz"
THREE_MODULE = ROOT / "node_modules" / "three" / "build" / "three.module.js"
WWW = ROOT / "www"

EXPECTED_SHA256 = "761b68db1af999c6420eb35cf130c65f5bf9ccf38e1f0b50be645e64e3907453"
ENCODED_LENGTH = 227484
GAP_LENGTH = 87491
GAP_RANGES = [
    (0, 2001),
    (22000, 24001),
    (44000, 46001),
    (66000, 90001),
    (110000, 112001),
    (132000, 134001),
    (154000, 156001),
    (176000, ENCODED_LENGTH),
]
SOURCE_SEGMENTS = [
    ("01", 2001),
    ("02", 24001),
    ("03", 46001),
    ("05", 90001),
    ("06", 112001),
    ("08", 156001),
]
THREE_CDN = "https://unpkg.com/three@0.160.0/build/three.module.js"


def read_source_archive() -> bytes:
    if DIRECT_ARCHIVE.is_file():
        archive = DIRECT_ARCHIVE.read_bytes()
    else:
        encoded = [""] * ENCODED_LENGTH
        for number, offset in SOURCE_SEGMENTS:
            part = (SOURCE / "segments" / f"segment-{number}.b64").read_text(encoding="ascii").strip()
            if len(part) != 19999:
                raise SystemExit(f"Source segment {number} has an unexpected length: {len(part)}")
            encoded[offset:offset + len(part)] = part

        gap_files = sorted((SOURCE / "gap-parts").glob("gap-*.b64"))
        gap_text = "".join(p.read_text(encoding="ascii").strip() for p in gap_files)
        if len(gap_text) != GAP_LENGTH:
            raise SystemExit(f"Expected {GAP_LENGTH} recovery characters; found {len(gap_text)}")

        repair_files = sorted((SOURCE / "segment-repair").glob("repair-*.b64"))
        repair_text = "".join(p.read_text(encoding="ascii").strip() for p in repair_files)
        if len(repair_text) != 19999:
            raise SystemExit(f"Expected 19999 corrected source characters; found {len(repair_text)}")
        encoded[134001:154000] = repair_text

        cursor = 0
        for start, end in GAP_RANGES:
            count = end - start
            encoded[start:end] = gap_text[cursor:cursor + count]
            cursor += count
        if cursor != len(gap_text) or any(not char for char in encoded):
            raise SystemExit("The compressed source reconstruction is incomplete.")

        try:
            archive = base64.b64decode("".join(encoded), validate=True)
        except Exception as exc:
            raise SystemExit(f"The compressed source is not valid base64: {exc}") from exc

    digest = hashlib.sha256(archive).hexdigest()
    if digest != EXPECTED_SHA256:
        raise SystemExit(f"Source archive SHA-256 mismatch: {digest}")
    return archive


def main() -> None:
    if not THREE_MODULE.is_file():
        raise SystemExit(f"Missing local Three.js runtime: {THREE_MODULE}")

    try:
        html = lzma.decompress(read_source_archive()).decode("utf-8")
        html = html.replace("Deep in Debt", "DEEP DEBT")
        html = html.replace("<h1>Deep in<br />Debt</h1>", "<h1>DEEP<br />DEBT</h1>")
    except Exception as exc:
        raise SystemExit(f"Could not decode the original game source: {exc}") from exc

    if "DEEP DEBT" not in html:\n        raise SystemExit("The DEEP DEBT title rename did not apply.")\n    if THREE_CDN not in html:
        raise SystemExit("The expected Three.js import URL was not found in the game.")
    html = html.replace(THREE_CDN, "./vendor/three.module.js")
    if THREE_CDN in html:
        raise SystemExit("A remote Three.js dependency remains in the prepared game.")

    WWW.mkdir(parents=True, exist_ok=True)
    (WWW / "index.html").write_text(html, encoding="utf-8", newline="\n")
    vendor = WWW / "vendor"
    vendor.mkdir(parents=True, exist_ok=True)
    shutil.copy2(THREE_MODULE, vendor / "three.module.js")
    print(f"Prepared DEEP DEBT: {len(html):,} HTML characters")
    print("Verified source archive SHA-256 and bundled Three.js locally.")


if __name__ == "__main__":
    main()
