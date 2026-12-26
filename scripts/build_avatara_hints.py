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
import unicodedata
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSES = ROOT / "data/srs/abhidhammavatara_verses.json"
DICT = ROOT / "data/dictionary/pali_core.json"
CURATED = ROOT / "data/srs/abhidhammavatara_hints_en.json"
OUT = ROOT / "data/srs/abhidhammavatara_hints.json"
OVERRIDES = ROOT / "scripts/avatara_hint_overrides.json"

MIN_HINT_SHARE = 0.25  # at least this share of each verse's unknown content words gets a hint
MAX_LEMMA_DF = 300  # lemmas in more verses than this are treated as already known (e.g. "hoti")
_LET = "A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶ"
WORD_RE = re.compile(rf"[{_LET}]+(?:['’][{_LET}]+)*")

UNTRANSLATABLE = {
    "buddha", "dhamma", "tathāgata", "abhidhamma", "piṭaka", "bhikkhu", "deva", "saṅgha", "citta", "cetasika",
}
# The project's "Pāli terms are never translated" policy (scripts/apply_pt_terms_policy.py,
# apply_terms_policy_tier1.py, apply_onhold_terms_policy.py). A hint would translate them, so they are treated
# as known: never hinted and never counted. They are matched as a word prefix or as an exact lemma / compound
# part, not as a substring, because some are short enough to sit inside other words
# ("panna" in uppanna "arisen", "sati" in vīsati "twenty").
POLICY_TERMS = {
    "kilesa", "kusala", "akusala", "manas", "mano", "vedanā", "saññā", "sati", "paññā", "dukkha", "taṇhā",
    "upādāna", "samādhi", "jhāna", "hiri", "ottappa", "sahajāta", "sappaṭigha", "pīti", "paṭiccasamuppāda",
}
# Copula and a few very frequent adverbs: treated as known grammar, so they are neither hinted nor counted.
# Without this, "is" (hoti/honti/siyā/natthi) would make up a fifth of all hints and teach nothing.
GRAMMAR_KNOWN = {
    "hoti", "honti", "bhavati", "bhavanti", "atthi", "natthi", "siyā", "siyuṃ",
    "tathā", "idha", "tattha", "sa",
}
# Particles that appear inside compounds ("tatha+eva+akusala") and add nothing to their gloss.
COMPOUND_PARTICLES = {
    "tatha", "eva", "api", "pi", "ca", "hi", "nu", "ti", "iti", "na", "va", "vā",
    # Case endings that the dictionary splits off as their own parts.
    "assa", "ssa", "esaṃ", "etesaṃ", "tesaṃ", "yesaṃ", "kassa", "ānaṃ",
}
# Parts of speech that are not content words for this purpose.
FUNCTION_POS = {
    "ind.", "pron.", "sandhi", "pref.", "suf.", "letra", "abrev.", "excl.", "cpd.",
}
PAREN_LEAD = re.compile(r"^\([^)]*\)\s*")
MAX_GLOSS_CHARS = 30
MAX_COMPOUND_GLOSS_CHARS = 40
# Curated words of the chapter 0 draft that are compounds or names the dictionary does not resolve.
CURATED_PT_ES = {
    "pāṭavatthāya": ("para a proficiência", "para la pericia"),
    "mohakavāṭassa": ("da porta", "de la puerta"),
    "makarākaraṃ": ("do oceano", "del océano"),
    "hatthasāramanuttaraṃ": ("manual", "manual"),
    "samāsena": ("resumidamente", "brevemente"),
}


def fold(text: str) -> str:
    """Lower-case and strip diacritics, so bhikkhū / bhikkhu and saṅgha / sangha compare equal."""
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def first_gloss(text: str) -> str:
    """First meaning of a dictionary gloss, without grammar tags, trimmed to a short label."""
    head = (text or "").split(";")[0].strip()
    head = PAREN_LEAD.sub("", head).strip().rstrip(".,")
    return head


class Resolver:
    """Resolves a surface word to a dictionary lemma and a short pt/en/es gloss.

    Shared by this script (key-word hints) and build_avatara_wordgloss.py (word-by-word meanings).
    """

    # Sandhi endings that dictionary forms often lack: "passaddhīti" = "passaddhī" + "iti", "obhāsoti", ...
    SANDHI_SUFFIXES = ("iti", "ti", "oti", "nti", "ñca", "ca")
    # Locative and genitive endings that fail to resolve on their own ("kāverapaṭṭane" -> "kāverapaṭṭana").
    CASE_ENDINGS = ("e", "ṃ", "ssa", "esu", "aṃ")

    def __init__(self) -> None:
        dictionary = json.loads(DICT.read_text(encoding="utf-8"))
        self.entries = {e["h"]: e for e in dictionary["entries"]}
        self.forms = dictionary["forms"]
        override_doc = json.loads(OVERRIDES.read_text(encoding="utf-8"))
        self.overrides = {k: v for k, v in override_doc.items() if not k.startswith("_")}
        # Word-level corrections, checked before the lemma: the dictionary resolves some forms to the wrong lemma
        # ("mato" -> "ma", "kato" -> "ka", "satto" -> "seven"). A null value means the word is never a hint.
        self.word_overrides: dict[str, dict[str, str] | None] = override_doc.get("_words", {})

    def lemma_of(self, word: str) -> str | None:
        entries, forms = self.entries, self.forms
        for cand in (word, word.lower()):
            lem = forms.get(cand, cand)
            if lem in entries or ("+" in lem and all(part in entries for part in lem.split("+"))):
                return lem
        low = word.lower()
        for suffix in self.SANDHI_SUFFIXES + self.CASE_ENDINGS:
            if low.endswith(suffix) and len(low) - len(suffix) >= 4:
                stem = low[: -len(suffix)]
                for cand in (stem, stem + "a", stem + "ā", stem + "i", stem + "ī"):
                    lem = forms.get(cand, cand)
                    if lem in entries:
                        return lem
        return None

    def is_known(self, word: str, lemma: str) -> bool:
        low = fold(word)
        if any(fold(stem) in low for stem in UNTRANSLATABLE):
            return True
        if lemma in GRAMMAR_KNOWN or low in GRAMMAR_KNOWN:
            return True
        parts = [fold(part) for part in lemma.split("+")]
        policy = [fold(term) for term in POLICY_TERMS]
        if any(low.startswith(term) for term in policy) or any(part in policy for part in parts):
            return True
        return any(part in {fold(term) for term in UNTRANSLATABLE} for part in parts)

    def gloss_of(self, lemma: str, function_words: bool = False) -> dict[str, str] | None:
        """Short gloss of a lemma. With function_words, particles and pronouns get their gloss too."""
        entries = self.entries
        if lemma in self.overrides:
            return dict(self.overrides[lemma])
        if "+" in lemma:
            # Compound: join the glosses of its content parts ("moha + kavāṭa" -> "delusion + door").
            # Function parts (te, tatha, eva, ...) have no gloss of their own and are simply left out.
            # Short parts (-ka, -ta, -ya, ...) are suffixes: their own glosses would mislead ("small + about hair").
            pieces = lemma.split("+")
            core = [part for part in pieces if len(part) > 2 and part not in COMPOUND_PARTICLES]
            glosses = [self.gloss_of(part) for part in core]
            # Every real content part must be glossed; a part the dictionary cannot gloss makes the whole gloss unreliable.
            if not core or any(g is None for g in glosses):
                return None
            # One content part is fine only when the rest of the compound is particles ("tatha+eva+akusala").
            if len(core) < 2 and any(part not in COMPOUND_PARTICLES and len(part) > 2 for part in pieces if part not in core):
                return None
            parts = glosses
            joined = {lang: " + ".join(g[lang] for g in parts) for lang in ("pt", "en", "es")}
            if any(len(text) > MAX_COMPOUND_GLOSS_CHARS for text in joined.values()):
                return None
            return joined
        if lemma not in entries:
            return None
        senses = entries[lemma]["senses"]
        for sense in senses:
            if sense.get("pos") in FUNCTION_POS and not function_words:
                continue
            raw_en = sense.get("en", "")
            # Grammatical senses ("(gram) negative prefix na") are not vocabulary glosses.
            if raw_en.startswith("(gram") or "prefix" in raw_en or "suffix" in raw_en:
                continue
            en, pt, es = first_gloss(raw_en), first_gloss(sense.get("pt", "")), first_gloss(sense.get("es", ""))
            if not en or en.startswith("(") or len(en) > MAX_GLOSS_CHARS or not pt or not es:
                continue
            return {"pt": pt, "en": en, "es": es}
        return None


def main() -> int:
    verses = json.loads(VERSES.read_text(encoding="utf-8"))["verses"]
    resolver = Resolver()
    lemma_of, is_known, gloss_of = resolver.lemma_of, resolver.is_known, resolver.gloss_of
    word_overrides = resolver.word_overrides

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
    nothing_to_hint: list[int] = []  # verses whose content words are all known, grammar, or pāda-initial
    for v in verses:
        n = v["n"]
        if n in curated:
            hints = []
            for h in curated[n]:
                reviewed = word_overrides.get(h["word"])
                if reviewed:
                    hints.append({"line": h["line"], "word": h["word"], "gloss": dict(reviewed)})
                    continue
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
            if word in word_overrides and word_overrides[word] is None:
                continue
            if word in word_overrides and not lem:
                lem = word
            if not lem or is_known(word, lem):
                # Known words are never glossed. A form containing a known stem ("bhikkhuno", "maggacittaṃ")
                # or a compound with a known part is left out too.
                continue
            count = df[lem]
            if count > MAX_LEMMA_DF:
                continue
            gloss = dict(word_overrides[word]) if word in word_overrides else gloss_of(lem)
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
            lem = lemma_of(word) or word
            if lem in used_lemmas:
                continue
            used_lemmas.add(lem)
            picked.append((li, wi, word, gloss))
        picked.sort(key=lambda p: (p[0], p[1]))
        if eligible:
            shares.append((len(picked) / eligible, n))
        else:
            nothing_to_hint.append(n)
        out_verses.append({
            "n": n,
            "hints": [{"line": li, "word": word, "gloss": gloss} for li, _, word, gloss in picked],
        })

    below = [(sh, n) for sh, n in shares if sh < MIN_HINT_SHARE]
    if shares:
        print(f"hint share per verse: min {min(sh for sh, _ in shares):.2f} over {len(shares)} verses; below target: {len(below)}")
    quality = {
        "versesChecked": len(shares),
        "minHintShare": round(min((sh for sh, _ in shares), default=0.0), 4),
        "versesBelowTarget": len(below),
        "versesWithoutHints": sum(1 for v in out_verses if not v["hints"]),
        "versesWithNothingToHint": nothing_to_hint,
        "hintCount": sum(len(v["hints"]) for v in out_verses),
    }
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
            "untranslatableExcluded": sorted(UNTRANSLATABLE | POLICY_TERMS),
            "grammarKnownExcluded": sorted(GRAMMAR_KNOWN),
            "preferRecurringLemmas": True,
            "maxLemmaVerses": MAX_LEMMA_DF,
        },
        "quality": quality,
        "verses": out_verses,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    hinted = sum(1 for v in out_verses if v["hints"])
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out_verses)} verses, {hinted} with hints")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
