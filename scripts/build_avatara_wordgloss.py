#!/usr/bin/env python3
"""Build the word-by-word meanings for the Abhidhammāvatāra reading mode.

Output: data/srs/abhidhammavatara_words.json

Every word form that occurs in the verse bank gets, where it can be resolved, a short gloss in pt / en / es:

  1. scripts/avatara_wordgloss_overrides.json — hand-reviewed glosses keyed by surface form (flag "r");
  2. a project "never translate" term (sati, vedanā, citta, …) — shown as the Pāli term itself (flag "t");
  3. the dictionary sense of a single lemma, function words included (flag "d").

Compounds the dictionary splits on its own are left out: its splits are often wrong ("pañcuttarasate" ->
"five + said + tastes"), and a wrong meaning misleads more than none. Chapters 1–4 have every compound and
unresolved word reviewed in the overrides file; elsewhere such words show no meaning and can be looked up in
the dictionary panel.

Run after editing the overrides:

    python3 scripts/build_avatara_wordgloss.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_avatara_hints import ROOT, VERSES, WORD_RE, Resolver  # noqa: E402

OVERRIDES = ROOT / "scripts/avatara_wordgloss_overrides.json"
OUT = ROOT / "data/srs/abhidhammavatara_words.json"
REVIEWED_CHAPTERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]


def main() -> int:
    verses = json.loads(VERSES.read_text(encoding="utf-8"))["verses"]
    resolver = Resolver()
    overrides = {k: v for k, v in json.loads(OVERRIDES.read_text(encoding="utf-8")).items() if not k.startswith("_")}

    forms: dict[str, list[str]] = {}
    tokens = 0
    glossed = 0
    reviewed_missing: list[tuple[int, str]] = []
    for v in verses:
        for line in v["p"]:
            for m in WORD_RE.finditer(line):
                word = m.group(0)
                tokens += 1
                if word not in forms:
                    entry = resolve(word, resolver, overrides)
                    if entry:
                        forms[word] = entry
                if word in forms:
                    glossed += 1
                elif v["c"] in REVIEWED_CHAPTERS:
                    reviewed_missing.append((v["n"], word))

    payload = {
        "schemaVersion": 1,
        "work": "abhidhammavatara",
        "status": "chapters 1-12 reviewed; other chapters dictionary-only",
        "reviewedChapters": REVIEWED_CHAPTERS,
        "flags": {"r": "reviewed by hand", "t": "Pāli term kept untranslated", "d": "dictionary sense"},
        "forms": dict(sorted(forms.items())),
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(forms)} forms, {glossed}/{tokens} words ({glossed / tokens:.1%}) with a meaning")
    if reviewed_missing:
        print(f"{len(reviewed_missing)} words in reviewed chapters have no meaning:", file=sys.stderr)
        for n, word in reviewed_missing:
            print(f"  v{n}: {word}", file=sys.stderr)
        return 1
    return 0


def resolve(word: str, resolver: Resolver, overrides: dict[str, list[str]]) -> list[str] | None:
    """[pt, en, es, flag] for one surface form, or None when it has no trustworthy meaning."""
    if word in overrides:
        pt, en, es = overrides[word]
        return [pt, en, es, "r"]
    lemma = resolver.lemma_of(word)
    if not lemma:
        return None
    if resolver.is_known(word, lemma) and "+" not in lemma:
        return [lemma, lemma, lemma, "t"]
    if "+" in lemma:
        return None
    gloss = resolver.gloss_of(lemma, function_words=True)
    if not gloss:
        return None
    return [gloss["pt"], gloss["en"], gloss["es"], "d"]


if __name__ == "__main__":
    raise SystemExit(main())
