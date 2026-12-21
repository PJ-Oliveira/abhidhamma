#!/usr/bin/env python3
"""Builds data/srs/abhidhammavatara_synonyms.json from the reviewed synonym tables.

Source: scripts/avatara_synonyms_<lang>.tsv, one word per line:
    <Pāli word as it appears in the verses>TAB<synonym 1> | <synonym 2> [| <synonym 3>]

Each word gets two or three near-synonyms in that language. They should be close in meaning but not
the same wording as the gloss the verse already shows, so the hover adds something. The script checks
every line and exits non-zero on any problem; it never writes a partial file.

Usage:
    python3 scripts/build_avatara_synonyms.py            # build (fails on any bad line)
    python3 scripts/build_avatara_synonyms.py --report   # also print coverage per language
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSES = ROOT / "data/srs/abhidhammavatara_verses.json"
WORDS = ROOT / "data/srs/abhidhammavatara_words.json"
OUT = ROOT / "data/srs/abhidhammavatara_synonyms.json"
SOURCES = sorted((ROOT / "scripts").glob("avatara_synonyms_*.tsv"))
LANGS = ("pt", "en", "es")
WORD_RE = re.compile(r"[^\W\d_]+(?:['’][^\W\d_]+)*", re.UNICODE)


def verse_words() -> set[str]:
    verses = json.loads(VERSES.read_text(encoding="utf-8"))["verses"]
    words: set[str] = set()
    for v in verses:
        lines = v["p"] if "p" in v else v["lines"]
        words.update(WORD_RE.findall(" ".join(lines)))
    return words


def main() -> int:
    report = "--report" in sys.argv
    words = verse_words()
    forms = json.loads(WORDS.read_text(encoding="utf-8"))["forms"]
    errors: list[str] = []
    tables: dict[str, dict[str, list[str]]] = {lang: {} for lang in LANGS}

    for path in SOURCES:
        lang = path.stem.rsplit("_", 1)[-1]
        if lang not in LANGS:
            errors.append(f"{path.name}: unknown language {lang!r}")
            continue
        for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            if not raw.strip() or raw.startswith("#"):
                continue
            where = f"{path.name}:{lineno}"
            if "\t" not in raw:
                errors.append(f"{where}: missing TAB between word and synonyms")
                continue
            word, rest = raw.split("\t", 1)
            word = word.strip()
            if word not in words:
                errors.append(f"{where}: {word!r} is not a word in the verses")
                continue
            if word in tables[lang]:
                errors.append(f"{where}: {word!r} listed twice")
                continue
            alts = [a.strip() for a in rest.split("|")]
            if not 2 <= len(alts) <= 3:
                errors.append(f"{where}: {word!r} needs 2 or 3 synonyms, found {len(alts)}")
                continue
            if any(a == "" for a in alts):
                errors.append(f"{where}: {word!r} has an empty synonym")
                continue
            if len({a.lower() for a in alts}) != len(alts):
                errors.append(f"{where}: {word!r} repeats a synonym")
                continue
            gloss = forms.get(word, [""])[0].strip().lower() if lang == "pt" else ""
            if gloss and any(a.lower() == gloss for a in alts):
                errors.append(f"{where}: {word!r} repeats the verse gloss {gloss!r}")
                continue
            tables[lang][word] = alts

    if errors:
        print("\n".join(errors), file=sys.stderr)
        print(f"\n{len(errors)} problem(s); nothing written.", file=sys.stderr)
        return 1

    if report:
        for lang in LANGS:
            done = len(tables[lang])
            print(f"{lang}: {done}/{len(words)} words ({100 * done / len(words):.1f}%)")

    out = {"schemaVersion": 1}
    for lang in LANGS:
        if tables[lang]:
            out[lang] = {w: tables[lang][w] for w in sorted(tables[lang])}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
