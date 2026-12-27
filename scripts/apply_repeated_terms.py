#!/usr/bin/env python3
"""Remove Pāli terms that only repeat themselves in the PT and ES translations.

The policy "Pāli terms are not translated" was applied to the corpus word by word. Where the source explains a term
("paññā, wisdom"; "kusala (wholesome)") the explanation became the term again: "paññā, paññā"; "kusala (kusala)".
This script keeps the term once. The few glossary entries that were left with no definition at all get it back, with
the words of docs/09_abhidhamma_knowledge_base_en.md, section 9.

Usage:
  python3 scripts/apply_repeated_terms.py          # list the changes
  python3 scripts/apply_repeated_terms.py --apply  # write them
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

from apply_pali_spelling import writing_requested

WORKS = Path(__file__).resolve().parent.parent / "data" / "works"

# The books of today are written in English, so "X, X" is always "X, explanation". In the canon a repetition can be
# the text itself ("Nibbāna, Nibbāna"; the list "the goad, wisdom, the faculty of wisdom").
MODERN = {
    "abhidhamma-in-daily-life", "alone-with-dhamma", "buddhism-in-daily-life", "buddhism-learning-to-understand-life",
    "dhamma-now", "dhamma-now-2", "introduction-to-the-abhidhamma", "letters-on-vipassana", "listening-to-the-dhamma",
    "path-without-ownership", "the-buddhas-path", "the-buddhist-teaching-on-physical-phenomena",
    "the-conditionality-of-life",
}
TERM = (
    r"(?:(?:a|mahā-)?(?:kusala|kiriya|vipāka)|dhammas?|cetasikas?|cittas?|jhānas?|diṭṭhi|sati|samādhi|rūpas?|kilesas?"
    r"|paññā|pīti|vedanā|saññā|saṅkhāras?|viññāṇa|javanas?|kamma|lobha|dosa|moha|alobha|adosa|amoha|khandhas?|samatha"
    r"|vipassanā|bhavaṅga|taṇhā|upādāna|nibbāna|mettā|karuṇā|muditā|upekkhā|sukha|dukkha|vitakka|vicāra|phassa|cetanā"
    r"|manasikāra|ekaggatā|viriya|saddhā|sīla|dāna|hetus?|hiri|ottappa|āsavas?|anusayas?|nīvaraṇas?|avijjā|anattā"
    r"|anicca|kasiṇas?|bhūmis?)"
)
BRACKET = re.compile(rf"(?<![\w-])({TERM}) \(\1\)", re.I)
ART = r"(?:o |a |la |el )?"
APPOSITION = re.compile(rf"(?<![\w-])(?<!no )(?<!não )({TERM})(?:, {ART}| (?:ou|o) {ART})\1(?=[,.;)]|$)(,(?= ))?", re.I)

# After the repetition goes, these clauses need no comma: "why paññā, paññā, is essential" -> "why paññā is essential".
JOINS = re.compile(r" (?:é essencial|es esencial|é um dos|es uno de|é um sobhana|es un sobhana|é o cetasika|es el cetasika"
                   r"|ser alcançad|possa ser|apenas pode|solo puede|pode ser|e a lembrança|y el recuerdo)")

# (file, segment, language) -> what to write instead of an empty definition
KILESA = ("kilesa: kilesas.", "kilesa: impureza mental.")
DEFINITIONS = {
    ("abhidhamma-in-daily-life/texto__0.json", 740, "pt"): [("— kilesas", "— impureza mental")],
    ("abhidhamma-in-daily-life/texto__0.json", 740, "es"): [("— kilesas", "— impureza mental")],
    ("abhidhamma-in-daily-life/texto__0.json", 798, "pt"): [("— pīti, pīti, entusiasmo", "— alegria, arrebatamento, entusiasmo")],
    ("abhidhamma-in-daily-life/texto__0.json", 863, "pt"): [("— upādāna", "— apego")],
    ("abhidhamma-in-daily-life/texto__0.json", 863, "es"): [("— upādāna", "— aferramiento")],
    ("abhidhamma-in-daily-life/texto__0.json", 869, "pt"): [("— vedanā", "— sensação")],
    ("abhidhamma-in-daily-life/texto__0.json", 869, "es"): [("— vedanā", "— sensación")],
    ("buddhism-in-daily-life/texto__18.json", 321, "pt"): [KILESA, ("kusala: kusala, kusala", "kusala: salubre, hábil")],
    ("buddhism-in-daily-life/texto__18.json", 321, "es"): [KILESA, ("kusala: kusala, kusala", "kusala: saludable, hábil")],
    ("buddhism-in-daily-life/texto__18.json", 327, "pt"): [
        ("upādāna: upādāna.", "upādāna: apego."), ("vedanā: vedanā.", "vedanā: sensação.")],
    ("buddhism-in-daily-life/texto__18.json", 327, "es"): [
        ("upādāna: upādāna.", "upādāna: aferramiento."), ("vedanā: vedanā.", "vedanā: sensación.")],
    ("dhamma-now-2/texto.json", 777, "es"): [("— kusala, kusala", "— saludable, hábil")],
    ("dhamma-now-2/texto.json", 830, "es"): [("— upādāna", "— aferramiento")],
    ("the-buddhist-teaching-on-physical-phenomena/texto.json", 440, "pt"): [("kusala kusala, kusala", "kusala salubre, hábil")],
    ("the-buddhist-teaching-on-physical-phenomena/texto.json", 440, "es"): [("kusala kusala, kusala", "kusala saludable, hábil")],
}


def once(text: str, modern: bool) -> str:
    """The text with each repeated term written once."""
    text = BRACKET.sub(r"\1", text)
    if not modern:
        return text

    def keep_first(m: re.Match[str]) -> str:
        comma = m[2] or ""
        return m[1] + ("" if JOINS.match(text, m.end()) else comma)

    return APPOSITION.sub(keep_first, text)


def main() -> int:
    apply = writing_requested()
    changed = 0
    for path in sorted(WORKS.rglob("*.json")):
        if path.name == "index.json":  # the contents of a work, not text
            continue
        raw = path.read_text(encoding="utf-8")
        segments = json.loads(raw)
        # Files differ in their layout: keep the one of each file, so that only the texts change.
        styles = ({"indent": 2}, {"indent": 1}, {"separators": (",", ":")}, {})
        style = next(st for st in styles if json.dumps(segments, ensure_ascii=False, **st) == raw.rstrip())
        before = changed
        for seg in segments:
            for lang in ("pt", "es"):
                old = new = seg.get(lang) or ""
                for wrong, right in DEFINITIONS.get((f"{path.parent.name}/{path.name}", seg["id"], lang), []):
                    new = new.replace(wrong, right)
                new = once(new, path.parent.name in MODERN)
                if new != old:
                    seg[lang] = new
                    changed += 1
                    if not apply:
                        i = len(os.path.commonprefix([old, new]))
                        print(f"{path.parent.name}/{path.name} {seg['id']} {lang}: …{new[max(0, i - 45):i + 45]}…".replace("\n", " "))
        if apply and changed != before:
            path.write_text(json.dumps(segments, ensure_ascii=False, **style) + raw[len(raw.rstrip()):], encoding="utf-8")
    print(f"{changed} segments {'changed' if apply else 'to change'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
