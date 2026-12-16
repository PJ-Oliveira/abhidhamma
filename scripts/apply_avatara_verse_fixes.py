#!/usr/bin/env python3
"""Apply reviewed PT/EN translations of Abhidhammāvatāra verses to the Mūla source.

Input:  scripts/avatara_verse_fixes.json
        { "<verse n>": { "pt": "...", "en": "...", "why": "short reason" }, ... }
        "pt" and "en" are optional; only the languages given are replaced. "why" is documentation only.
Target: the `gatha` segment(s) of that verse in data/works/abhidhammavatara/mula__*.json (the text the reader
        shows). A verse that spans several segments (only v. 1033) takes a list: "pt": ["seg 1", "seg 2"].
After:  rebuild the Anki verse bank with `python3 scripts/build_verse_bank.py`.

The source files keep their own serialisation (indent and trailing newline); a file is rewritten only if one of
its segments changed. Running the script twice changes nothing the second time.
"""
import glob
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "data/works/abhidhammavatara"
FIXES = ROOT / "scripts/avatara_verse_fixes.json"


def load(path: Path):
    raw = path.read_text(encoding="utf-8")
    indent = 2 if raw.startswith("[\n  ") else None
    return json.loads(raw), indent, raw.endswith("\n")


def main() -> int:
    fixes = {int(k): v for k, v in json.loads(FIXES.read_text(encoding="utf-8")).items() if not k.startswith("_")}
    files = sorted(glob.glob(str(WORK / "mula__*.json")), key=lambda f: int(re.findall(r"\d+", f)[-1]))
    docs = [(Path(f), *load(Path(f))) for f in files]

    # verse number -> list of (doc index, row index) of its gatha segments, in order
    where: dict[int, list[tuple[int, int]]] = {}
    current, last, stop = None, 0, False
    for di, (_, rows, _, _) in enumerate(docs):
        for ri, r in enumerate(rows):
            if r.get("rend") == "hangnum" and (r.get("paranum") or "").isdigit():
                n = int(r["paranum"])
                if n < last:
                    stop = True
                    break
                current, last = n, n
                where[n] = []
            elif r.get("rend") == "gatha" and current is not None:
                where[current].append((di, ri))
        if stop:
            break

    changed_docs: set[int] = set()
    changed = 0
    for n, fix in sorted(fixes.items()):
        segs = where.get(n)
        if not segs:
            print(f"verse {n}: not found", file=sys.stderr)
            return 1
        for lang in ("pt", "en"):
            if lang not in fix:
                continue
            values = fix[lang] if isinstance(fix[lang], list) else [fix[lang]]
            if len(values) != len(segs):
                print(f"verse {n} {lang}: {len(values)} text(s) for {len(segs)} segment(s)", file=sys.stderr)
                return 1
            for (di, ri), value in zip(segs, values):
                row = docs[di][1][ri]
                if row.get(lang) != value:
                    row[lang] = value
                    changed_docs.add(di)
                    changed += 1

    for di in sorted(changed_docs):
        path, rows, indent, nl = docs[di]
        text = json.dumps(rows, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":"))
        path.write_text(text + ("\n" if nl else ""), encoding="utf-8")
    print(f"{len(fixes)} verse fixes, {changed} segment fields changed in {len(changed_docs)} file(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
