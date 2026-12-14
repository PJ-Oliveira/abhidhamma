#!/usr/bin/env python3
"""Extract the verse bank (Abhidhammāvatāra vv. 1–1416) from data/works/abhidhammavatara/mula__*.json
into data/srs/abhidhammavatara_verses.json. Chapter ranges come from the SRS dataset (chapters[].verseRange);
verses 1-7 are the prologue (chapter 0). Only the first work in the corpus is used: the numbering restarts at 1
where the appended treatises begin (Nāmarūpapariccheda, Paramatthavinicchaya, Saccasaṅkhepa)."""
import glob, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "data/works/abhidhammavatara"
TAG = re.compile(r"<[^>]*>")


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", TAG.sub("", text or "")).strip()


def lines(text: str) -> list[str]:
    parts = re.split(r'</p>\s*<p[^>]*>', text or "")
    return [clean(p) for p in parts if clean(p)]


def main() -> int:
    ds = json.loads((ROOT / "data/srs/abhidhammavatara_dataset.json").read_text(encoding="utf-8"))
    ranges = []
    for ch in ds["chapters"]:
        nums = [int(n) for n in re.findall(r"\d+", ch["verseRange"])]
        ranges.append((ch["chapter"], nums[0], nums[-1]))

    def chapter_of(n: int) -> int:
        if n < ranges[0][1]:
            return 0
        for c, a, b in ranges:
            if a <= n <= b:
                return c
        return ranges[-1][0]

    files = sorted(glob.glob(str(WORK / "mula__*.json")), key=lambda f: int(re.findall(r"\d+", f)[-1]))
    rows = [r for f in files for r in json.loads(Path(f).read_text(encoding="utf-8"))]
    verses, last, pending = [], 0, None
    for r in rows:
        if r["rend"] == "hangnum" and (r.get("paranum") or "").isdigit():
            n = int(r["paranum"])
            if n < last:
                break  # appended treatises restart the numbering
            pending, last = n, n
            verses.append({"n": n, "c": chapter_of(n), "_src": [], "_t": {k: [] for k in ("pt", "en", "es")}})
        elif r["rend"] == "gatha" and pending is not None:
            # a verse can span several source segments (e.g. v. 1033): keep them all, in order
            cur = verses[-1]
            cur["_src"].append(r["pali"])
            for k in ("pt", "en", "es"):
                cur["_t"][k].append(clean(r.get(k, "")))
    verses = [
        {
            "n": v["n"],
            "c": v["c"],
            "p": lines(" </p><p> ".join(v["_src"])),
            "t": {k: " ".join(x for x in v["_t"][k] if x) for k in ("pt", "en", "es")},
        }
        for v in verses
    ]
    out = {"schemaVersion": 1, "work": "abhidhammavatara", "count": len(verses), "verses": verses}
    dest = ROOT / "data/srs/abhidhammavatara_verses.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(verses)} verses -> {dest} ({dest.stat().st_size // 1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
