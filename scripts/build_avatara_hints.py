#!/usr/bin/env python3
"""Build the per-verse key-word hints for the Abhidhammāvatāra Anki mode.

Output: data/srs/abhidhammavatara_hints.json

For every verse (vv. 1–1416) it picks up to MAX_HINTS strategic Pāli content words and attaches a
short gloss in pt / en / es, taken from the embedded Pāli dictionary (data/dictionary/pali_core.json).

Rules (same as the draft in data/srs/abhidhammavatara_hints_en.json):
  - no hint for the first word of each pāda (line);
  - no hint for function words (particles, pronouns, indeclinables, suffixes, numerals, sandhi);
  - the "already known" words (untranslatableExcluded) are never hinted and never counted in the base:
    a word whose form or any compound part is in that list is left out entirely;
  - no hint for capitalised proper names;
  - at least MIN_HINT_SHARE of each verse's unknown content words gets a hint (ceil, one per lemma);
  - prefer words whose lemma recurs across the work (recurring terms pay off most in Anki), skipping
    lemmas that are so frequent they are almost certainly already known;
  - keep the hand-written English draft for chapter 0 (curated words and glosses) and add pt/es for it.

The output is a draft: review it, then edit the file directly (it is read as data by the app).
"""
import collections
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSES = ROOT / "data/srs/abhidhammavatara_verses.json"
DICT = ROOT / "data/dictionary/pali_core.json"
CURATED = ROOT / "data/srs/abhidhammavatara_hints_en.json"
OUT = ROOT / "data/srs/abhidhammavatara_hints.json"

MIN_HINT_SHARE = 0.25  # at least this share of each verse's unknown content words gets a hint
MAX_LEMMA_DF = 300  # lemmas in more verses than this are treated as already known (e.g. "hoti")
_LET = "A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶ"
WORD_RE = re.compile(rf"[{_LET}]+(?:['’][{_LET}]+)*")

UNTRANSLATABLE = {
    "buddha", "dhamma", "tathāgata", "abhidhamma", "piṭaka", "bhikkhu", "deva", "saṅgha", "citta", "cetasika",
}
# Parts of speech that are not content words for this purpose.
FUNCTION_POS = {
    "ind.", "pron.", "sandhi", "pref.", "suf.", "letra", "abrev.", "excl.",
    "num.", "num. card.", "num. ord.", "num.ord.", "cpd.",
}
PAREN_LEAD = re.compile(r"^\([^)]*\)\s*")
MAX_GLOSS_CHARS = 30
# Curated words of the chapter 0 draft that are compounds or names the dictionary does not resolve.
CURATED_PT_ES = {
    "pāṭavatthāya": ("para a proficiência", "para la pericia"),
    "mohakavāṭassa": ("da porta", "de la puerta"),
    "makarākaraṃ": ("do oceano", "del océano"),
    "hatthasāramanuttaraṃ": ("manual", "manual"),
}


def first_gloss(text: str) -> str:
    """First meaning of a dictionary gloss, without grammar tags, trimmed to a short label."""
    head = (text or "").split(";")[0].strip()
    head = PAREN_LEAD.sub("", head).strip().rstrip(".,")
    return head


def main() -> int:
    verses = json.loads(VERSES.read_text(encoding="utf-8"))["verses"]
    dictionary = json.loads(DICT.read_text(encoding="utf-8"))
    entries = {e["h"]: e for e in dictionary["entries"]}
    forms = dictionary["forms"]

    def lemma_of(word: str) -> str | None:
        for cand in (word, word.lower()):
            lem = forms.get(cand, cand)
            if lem in entries or ("+" in lem and all(part in entries for part in lem.split("+"))):
                return lem
        return None

    def is_known(word: str, lemma: str) -> bool:
        low = word.lower()
        if any(stem in low for stem in UNTRANSLATABLE):
            return True
        return any(part.lower() in UNTRANSLATABLE for part in lemma.split("+"))

    def gloss_of(lemma: str) -> dict[str, str] | None:
        if "+" in lemma:
            # Compound: join the glosses of its parts ("moha + kavāṭa" -> "delusion + door").
            parts = [gloss_of(part) for part in lemma.split("+") if part in entries]
            if len(parts) < 2 or any(g is None for g in parts) or len(lemma.split("+")) != len(parts):
                return None
            return {lang: " + ".join(g[lang] for g in parts) for lang in ("pt", "en", "es")}
        if lemma not in entries:
            return None
        for sense in entries[lemma]["senses"]:
            if sense.get("pos") in FUNCTION_POS:
                continue
            en, pt, es = first_gloss(sense.get("en", "")), first_gloss(sense.get("pt", "")), first_gloss(sense.get("es", ""))
            if not en or en.startswith("(") or len(en) > MAX_GLOSS_CHARS or not pt or not es:
                continue
            return {"pt": pt, "en": en, "es": es}
        return None

    # Recurrence of each lemma across the whole work (document frequency over verses).
    df: collections.Counter[str] = collections.Counter()
    verse_words: dict[int, list[tuple[int, int, str]]] = {}
    for v in verses:
        seen: set[str] = set()
        words: list[tuple[int, int, str]] = []
        for li, line in enumerate(v["p"]):
            for wi, m in enumerate(WORD_RE.finditer(line)):
                words.append((li, wi, m.group(0)))
                lem = lemma_of(m.group(0))
                if lem:
                    seen.add(lem)
        df.update(seen)
        verse_words[v["n"]] = words

    curated = {}
    if CURATED.exists():
        for item in json.loads(CURATED.read_text(encoding="utf-8"))["verses"]:
            curated[item["n"]] = item["hints"]

    out_verses = []
    shares: list[tuple[float, int]] = []
    for v in verses:
        n = v["n"]
        if n in curated:
            hints = []
            for h in curated[n]:
                lem = lemma_of(h["word"])
                dict_gloss = gloss_of(lem) if lem else None
                gloss = {"en": h["gloss"]}
                if dict_gloss:
                    gloss["pt"], gloss["es"] = dict_gloss["pt"], dict_gloss["es"]
                elif h["word"] in CURATED_PT_ES:
                    gloss["pt"], gloss["es"] = CURATED_PT_ES[h["word"]]
                else:
                    print(f"warning: no pt/es gloss for curated word {h['word']} (verse {n})", file=sys.stderr)
                    continue
                hints.append({"line": h["line"], "word": h["word"], "gloss": gloss})
            out_verses.append({"n": n, "hints": hints})
            continue

        candidates = []
        eligible = 0
        for li, wi, word in verse_words[n]:
            if wi == 0:  # first word of a pāda
                continue
            if word[:1].isupper():
                continue
            lem = lemma_of(word)
            if not lem or is_known(word, lem):
                # Known words are never glossed. A form containing a known stem ("bhikkhuno", "maggacittaṃ")
                # or a compound with a known part is left out too.
                continue
            count = df[lem]
            if count > MAX_LEMMA_DF:
                continue
            gloss = gloss_of(lem)
            if not gloss:
                continue
            eligible += 1
            candidates.append((-count, li, wi, word, gloss))
        candidates.sort(key=lambda c: (c[0], c[1], c[2]))
        target = math.ceil(MIN_HINT_SHARE * eligible)
        picked = []
        used_lemmas: set[str] = set()
        for _, li, wi, word, gloss in candidates:
            if len(picked) >= target:
                break
            lem = lemma_of(word)
            if lem in used_lemmas:
                continue
            used_lemmas.add(lem)
            picked.append((li, wi, word, gloss))
        picked.sort(key=lambda p: (p[0], p[1]))
        if eligible:
            shares.append((len(picked) / eligible, n))
        out_verses.append({
            "n": n,
            "hints": [{"line": li, "word": word, "gloss": gloss} for li, _, word, gloss in picked],
        })

    payload = {
        "schemaVersion": 1,
        "work": "abhidhammavatara",
        "status": "auto-draft-review-pending",
        "source": "data/dictionary/pali_core.json (pt/en/es glosses); chapter 0 keeps the hand-written English draft",
        "rules": {
            "minHintShareOfUnknownContentWords": MIN_HINT_SHARE,
            "noHintFirstWordOfPada": True,
            "noHintFunctionWords": True,
            "noHintCapitalisedNames": True,
            "untranslatableExcluded": sorted(UNTRANSLATABLE),
            "preferRecurringLemmas": True,
            "maxLemmaVerses": MAX_LEMMA_DF,
        },
        "verses": out_verses,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    below = [(sh, n) for sh, n in shares if sh < MIN_HINT_SHARE]
    if shares:
        print(f"hint share per verse: min {min(sh for sh, _ in shares):.2f} over {len(shares)} verses; below target: {len(below)}")
    hinted = sum(1 for v in out_verses if v["hints"])
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out_verses)} verses, {hinted} with hints")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
