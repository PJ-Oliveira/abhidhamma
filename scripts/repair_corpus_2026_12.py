#!/usr/bin/env python3
"""Corpus repairs of the December 2026 audit (docs/REMEDIATION_PLAN_2026-12_en.md, C1-C8).

Two layers, both idempotent:
  1. scripts/corpus_repairs_2026_12.json: reviewed edits, segment by segment
     ("edits": [old, new, offset] triples; "set": whole translations that replace
     English placeholders; "phrases": [old, new] wording changes that follow the rules;
     "titles": chapter titles that ran into the first paragraph; "toc": contents
     entries that pointed to the wrong segment).
  2. Rules below: each one is limited to the field, work or Pali context in which
     it is certain.

Usage: python3 scripts/repair_corpus_2026_12.py [--check]
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKS = ROOT / "data" / "works"
TABLE = Path(__file__).with_name("corpus_repairs_2026_12.json")

L = r"[^\W\d_]"

# --- Contemporary books: Pali typed in an ASCII/PDF encoding --------------------------------
DOTTED_WORKS = {
    "buddhism-in-daily-life", "introduction-to-the-abhidhamma", "the-buddhas-path",
    "the-buddhist-teaching-on-physical-phenomena", "the-conditionality-of-life",
}
DOT = {"t": "ṭ", "d": "ḍ", "n": "ṇ", "l": "ḷ"}


def _tilde(m):
    r = m.group(0)
    trailing = " " if r.endswith(" ") else ""
    return ("ññ" if r.count("n") >= 2 or r.count("~") >= 2 else "ñ") + trailing


def fix_contemporary(work, v):
    v = v.replace("ı̄", "ī").replace("ṁ", "ṃ").replace("Ṁ", "Ṃ")
    v = v.replace("patthåna", "paṭṭhāna").replace("jhäna", "jhāna").replace("dvåråv", "dvārāv")
    if work not in DOTTED_WORKS:
        return v
    v = v.replace("nān ~ .a", "ñāṇa").replace("~Nyān", "Ñyān").replace("sab̄h", "sabh")
    v = re.sub(r"~[ \n]?n?[ \n]?~?[ \n]?n?(?:[ \n]?~)?", _tilde, v)
    v = v.replace("saññ nnā", "saññā").replace("viññnān", "viññān").replace("aññātañ-ñassāmī", "aññātaññassāmī")
    v = v.replace("ān .a", "ān.a").replace("Saman.aman.èikā", "Samaṇamaṇḍikā")
    v = re.sub(r"n\.(?=[gk])", "ṅ", v)
    prev = None
    while prev != v:
        prev = v
        v = re.sub(rf"(?<={L})([tdnl])\.(?=[a-zāīūṭḍṇḷñ])(?!(?:html?|net|org|com)\b)", lambda m: DOT[m.group(1)], v)
    return v


# --- Undiacritised Pali in the PT/ES translations -------------------------------------------
PALI = {
    "samadhi": "samādhi", "samádhi": "samādhi", "jhana": "jhāna", "jhána": "jhāna", "jháña": "jhāna",
    "rupa": "rūpa", "rûpa": "rūpa", "arupa": "arūpa", "vipassana": "vipassanā", "vipaśyanā": "vipassanā",
    "vipaka": "vipāka", "kasina": "kasiṇa", "kásina": "kasiṇa", "kásiṇa": "kasiṇa",
    "sotapanna": "sotāpanna", "sakadagami": "sakadāgāmī", "sakadāgāmi": "sakadāgāmī",
    "anagami": "anāgāmī", "anāgāmi": "anāgāmī", "nibbana": "nibbāna", "níbbāna": "nibbāna",
    "parinibbana": "parinibbāna", "tipitaka": "tipiṭaka", "pitaka": "piṭaka", "pītaka": "piṭaka",
    "panna": "paññā", "vedana": "vedanā", "cetana": "cetanā", "bhávaná": "bhāvanā", "metta": "mettā",
    "karuna": "karuṇā", "mudita": "muditā", "upekkha": "upekkhā", "píti": "pīti",
    "sankhara": "saṅkhāra", "ayatana": "āyatana", "dhatu": "dhātu", "tanha": "taṇhā", "avijja": "avijjā",
    "anatta": "anattā", "vicikiccha": "vicikicchā", "abhinna": "abhiññā", "bhavanga": "bhavaṅga",
    "javaná": "javana", "dhammasangani": "dhammasaṅgaṇī", "dhammasangaṇi": "dhammasaṅgaṇī",
    "dhammasaṅgaṇi": "dhammasaṅgaṇī", "kathavatthu": "kathāvatthu", "vibhanga": "vibhaṅga",
    "vibhańga": "vibhaṅga", "dhatukatha": "dhātukathā", "dhātukatha": "dhātukathā",
    "puggalapannatti": "puggalapaññatti", "paticcasamuppada": "paṭiccasamuppāda",
    "paticcasamuppāda": "paṭiccasamuppāda", "satipatthana": "satipaṭṭhāna", "satipaṭṭhána": "satipaṭṭhāna",
    "satipaṭṭhana": "satipaṭṭhāna", "sammasambuddha": "sammāsambuddha", "patthāna": "paṭṭhāna",
    "parittajhana": "parittajhāna", "upacārajhana": "upacārajhāna", "rupajhana": "rūpajhāna",
    "arupajhana": "arūpajhāna", "arūpajjhana": "arūpajjhāna", "jhananga": "jhānaṅga",
    "vāyokasina": "vāyokasiṇa", "samadhikkhandha": "samādhikkhandha", "samadhiniddesa": "samādhiniddesa",
}
_PALI_RE = re.compile(
    r"(?<![\w/@:])(?<!\w\.)(?<!\wa-)(" + "|".join(sorted(map(re.escape, PALI), key=len, reverse=True)) + r")(s?)(?![\w@/])(?!\.\w)", re.I)


def _pali(m):
    word = PALI[m.group(1).lower()]
    return (word[0].upper() + word[1:] if m.group(1)[0].isupper() else word) + m.group(2)


# --- Policy vocabulary ----------------------------------------------------------------------
def keep_case(new):
    return lambda m: new[0].upper() + new[1:] if m.group(0)[0].isupper() else new


LOBHA = re.compile(r"lobh|lubbh", re.I)
RIVAL = re.compile(r"rāg|abhijjh|taṇh|gedh|gijjh|giddh|loluppa|(?<![mk])icch", re.I)


# dosa and moha: the wrong nouns are masculine and the right ones feminine, so a swap is made only
# when the article can be changed with it and nothing nearby has to agree with the old gender.
DOSA = re.compile(r"dos(?!o?agg)", re.I)
MOHA = re.compile(r"moh|mūḷh", re.I)
FEMININE = {"el": "la", "del": "de la", "al": "a la", "o": "a", "do": "da", "ao": "à", "no": "na", "pelo": "pela"}
SAFE_BEFORE = {
    "es": {"de", "con", "sin", "por", "y", "o", "u", "ni", "no", "en", "a", "como", "raíz", "gran"},
    "pt": {"de", "com", "sem", "por", "e", "ou", "nem", "não", "em", "a", "como"},
}
SAFE_AFTER = {
    "y", "e", "o", "u", "ou", "ni", "nem", "en", "em", "de", "del", "da", "do", "que", "como", "por", "para",
    "con", "com", "surge", "surgen", "surgem", "etc", "no", "não", "se", "tiene", "tienen", "tem", "a", "la", "el",
}
AGREES = re.compile(r"\b(?:es|son|está|están|sido|quedan?|fue(?:ron)?|é|são|foi|foram|estão|ambos|los (?:tres|dos)|"
                    r"os (?:três|dois)|todos|estos|estes|mismo|mesmo|propio|próprio)\b", re.I)


def swap_noun(v, lang, old, new):
    """Replace every occurrence of a masculine noun, or none: a half-changed segment would be worse."""
    out, last = [], 0
    for m in re.finditer(rf"(?:\b(\w+)(\s+|-))?\b({old})\b", v, re.I):
        before, gap, noun = m.group(1), m.group(2) or "", m.group(3)
        rest = v[m.end():]
        after = re.match(r"\s+(\w+)", rest)
        if after and after.group(1).lower() not in SAFE_AFTER:
            return v
        if AGREES.search(re.split(r"[.;:?!]", rest, maxsplit=1)[0]):
            return v
        word = new[0].upper() + new[1:] if noun[0].isupper() else new
        if before is None:
            prefix = ""
        elif before.lower() in FEMININE and gap != "-":
            earlier = v[:m.start()].split()[-1:] or [""]
            if earlier[0].lower() in ("todo", "mismo", "mesmo", "propio", "próprio"):
                return v
            article = FEMININE[before.lower()]
            prefix = (article[0].upper() + article[1:] if before[0].isupper() else article) + gap
        elif before.lower() in SAFE_BEFORE[lang]:
            if before.lower() == "gran" and re.search(r"\b(?:el|un|del|al|este|ese)\s+$", v[last:m.start()], re.I):
                return v
            if gap == "-":
                article = re.search(r"\b(el|del|al|o|do|ao)\s+$", v[last:m.start()], re.I)
                if article:
                    return v
            prefix = ("o" if before == "u" else before) + gap
        else:
            return v
        out.append(v[last:m.start()] + prefix + word)
        last = m.end()
    return "".join(out) + v[last:] if out else v


def fix_pt(work, pali, v):
    v = re.sub(r"\bA(?:bh|b)idharma\b", "Abhidhamma", v)
    v = v.replace("sabhāvadharma", "sabhāvadhamma")
    v = v.replace("em tradições comentariais mais antigas", "em tradições mais antigas dos comentários")
    if LOBHA.search(pali) and not RIVAL.search(pali):
        v = re.sub(r"\bganância\b", keep_case("avidez"), v, flags=re.I)
    if DOSA.search(pali) and "aversão" not in v.lower():
        v = swap_noun(v, "pt", "ódio", "aversão")
    return v


def fix_es(work, pali, v):
    v = v.replace("Abhidharma", "Abhidhamma").replace("sabhāvadharma", "sabhāvadhamma").replace("«adharma»", "«adhamma»")
    v = v.replace("los Kármas", "los kammas").replace("Kárma", "kamma")
    v = v.replace("todos los estados dhámicos kusala", "todos los dhammas kusala")
    v = re.sub(r"\bun def?lamento\b|\bun defilamento\b", "una kilesa", v)
    v = re.sub(r"\blos (?:deflamentos|defilamentos)\b", "las kilesas", v)
    v = re.sub(r"\b(?:defla|defila)mento(s?)\b", r"kilesa\1", v)
    v = re.sub(r"\bdelusión\b", keep_case("ilusión"), v, flags=re.I)
    if LOBHA.search(pali) and not RIVAL.search(pali):
        v = re.sub(r"\bcodicia\b", keep_case("avidez"), v, flags=re.I)
    if DOSA.search(pali) and "aversión" not in v.lower():
        v = swap_noun(v, "es", "odio", "aversión")
    if MOHA.search(pali) and "ilusión" not in v.lower() and not re.search(r"māyā|sāṭh|saṭh|vañc", pali, re.I):
        v = swap_noun(v, "es", "engaño|delirio", "ilusión")
    return re.sub(r"\by (?=ilusión\b)", "e ", v)


def fix_segment(work, seg):
    book = work.split("/")[0]
    contemporary = book in CONTEMPORARY
    pali = seg.get("pali") or ""
    for key in ("pali", "en", "pt", "es"):
        v = seg.get(key)
        if not v:
            continue
        v = v.replace('\\"', '"').replace("\u00ad", "")
        if contemporary:
            v = fix_contemporary(book, v)
        elif key == "pali":
            v = v.replace("\\100 ", "")
            v = re.sub(r"(?<=[\s–])5[13](?=(?:asañña|anantarūpa))", "", v)
        else:
            v = v.replace("ṁ", "ṃ").replace("Ṁ", "Ṃ")
            v = re.sub(r"`([^`\n]+)`", r"‘\1’", v)
        if key == "pt":
            v = fix_pt(work, pali, v).replace("vaḍ|dhako", "vaḍḍhako")
        if key == "es":
            v = fix_es(work, pali, v)
        if key in ("pt", "es"):
            v = _PALI_RE.sub(_pali, v)
        seg[key] = v


CONTEMPORARY = {
    "abhidhamma-in-daily-life", "alone-with-dhamma", "buddhism-in-daily-life",
    "buddhism-learning-to-understand-life", "dhamma-now", "dhamma-now-2",
    "introduction-to-the-abhidhamma", "lessons-in-abhidhamma", "letters-on-vipassana",
    "listening-to-the-dhamma", "path-without-ownership", "the-buddhas-path",
    "the-buddhist-teaching-on-physical-phenomena", "the-conditionality-of-life",
}


def apply_edits(v, edits):
    """Offsets refer to the original text, so edits run right to left; already repaired text is left alone."""
    if any(v[pos:pos + len(old)] != old for old, _, pos in edits):
        return v
    for old, new, pos in reversed(edits):
        v = v[:pos] + new + v[pos + len(old):]
    return v


PHYSICAL = "the-buddhist-teaching-on-physical-phenomena"
PRINTED_BOOKS = {
    PHYSICAL, "buddhism-in-daily-life", "the-buddhas-path", "introduction-to-the-abhidhamma",
    "the-conditionality-of-life", "path-without-ownership",
}
# "12 CHAPTER 2. ROOTS", "70 Buddhism in Daily Life", "18 Death and Rebirth"
HEAD_LEFT = re.compile(
    r"^(?:\d+|[ivxl]+) (?:CHAPTER \d+\. [^a-z]+|GLOSSARY|PREFACE|INTRODUCTION|Buddhism in Daily Life"
    r"|The Conditionality of Life|Death and Rebirth|The Seven Books of the Abhidhamma)$")
# "Chapter 12: Vipassanā 77", "Preface 1", "Glossary 129"
HEAD_RIGHT = re.compile(r"^(Chapter \d+: .{3,60}|Preface|Glossary|Books|Appendix \d) \d+$")
# Title of the book, printed on every page of it
HEAD_BOOK = {"A PATH WITHOUT OWNERSHIP"}
GLOSSARY = {"pali": "Glossary", "pt": "Glossário", "en": "Glossary", "es": "Glosario"}


def is_running_head(text, seen):
    text = text.strip()
    return bool(text in HEAD_BOOK or HEAD_LEFT.match(text) or HEAD_RIGHT.match(text) or (text.isupper() and text.casefold() in seen))


def repair_headings(work, segs, toc_ids, titles):
    """Drop the page headers that the PDF extraction copied into the text, and mark the chapters of the contents list.

    Some chapters have no other title than their first page header: that one stays, without the page number.
    """
    kept, seen = [], set()
    for seg in segs:
        text = seg["pali"].strip()
        if work == PHYSICAL and text.endswith(" GLOSSARY") and "glossary" not in seen:
            seg.update(GLOSSARY)
        elif is_running_head(text, seen):
            if seg["id"] not in toc_ids:
                continue
            for key in ("pali", "en", "pt", "es"):
                if seg.get(key):
                    seg[key] = re.sub(r" \d+$", "", seg[key])
        elif work == PHYSICAL and seg["rend"] != "bodytext" and re.match(r"(?:Questions )?\d", text):
            seg["rend"] = "bodytext"  # exercises and footnotes
        if seg["id"] in toc_ids and not (seg["rend"] == "bodytext" and len(text) > 90):
            seg["rend"] = "chapter"
        title = titles.get(str(kept[-1]["id"])) if kept else None
        for key, value in (title or {}).items():
            if seg[key].startswith(value + " "):  # the title ran into the first paragraph
                seg[key] = seg[key][len(value) + 1:]
                kept[-1][key] = f"{kept[-1][key]}: {value}"
        kept.append(seg)
        if seg["rend"] != "bodytext":
            seen.add(seg["pali"].strip().casefold())
    return kept


def contents_text(chunk, seg, key):
    """"Chapter 2" and the "The Truth of Suffering" under it become one entry."""
    following = chunk[chunk.index(seg) + 1:][:1]
    if re.match(r"^\w+ \d+$", seg[key]) and following and following[0]["rend"] == "subhead":
        return f"{seg[key]}: {following[0][key]}"
    return seg[key]


def sync_toc(work_id, moved):
    """Make counts, chunk starts and contents lists of one work match its files; all modern books are trilingual."""
    index_path, manifest_path = WORKS / work_id / "index.json", WORKS.parent / "manifest.json"
    raw = manifest_path.read_text("utf-8")
    manifest = json.loads(raw)
    work = next(w for ws in manifest["groups"].values() for w in ws if w["id"] == work_id)
    index_raw = index_path.read_text("utf-8")
    index = json.loads(index_raw)
    for entry in (work, index):
        if "languages" not in entry:
            parts = entry.pop("parts")
            entry.update(languages=["en", "pt", "es"], parts=parts)
    for key, part in work["parts"].items():
        if work_id not in PRINTED_BOOKS:
            continue
        chunks = [json.loads((WORKS / work_id / f).read_text("utf-8")) for f in part["files"]]
        where = {}
        for n, chunk in enumerate(chunks):
            for seg in chunk:
                where.setdefault(seg["id"], {})[n] = seg
        part["count"] = sum(map(len, chunks))
        part["chunkStarts"] = [chunk[0]["id"] for chunk in chunks]
        part["toc"] = [entry for entry in part["toc"] if moved.get(str(entry["id"]), entry["id"]) in where]
        for entry in part["toc"]:
            entry["id"] = moved.get(str(entry["id"]), entry["id"])
            places = where[entry["id"]]
            if entry["chunk"] not in places:
                entry["chunk"] = min(places)
            entry["text"] = fix_contemporary(work_id, entry["text"])
            seg = places[entry["chunk"]]
            if seg["rend"] == "bodytext":  # the only chapter whose title is still part of its first paragraph
                entry.update(pt="Capítulo 9: Glossário de termos pāli", es="Capítulo 9: Glosario de términos pāli")
                continue
            number = re.match(r"Chapter \d+: ", entry["text"])
            for lang in ("pt", "es"):
                entry[lang] = contents_text(chunks[entry["chunk"]], seg, lang)
                if number and not entry[lang].startswith("Capítulo"):
                    entry[lang] = number.group().replace("Chapter", "Capítulo") + entry[lang]
        listed = {entry["id"]: entry for entry in index["parts"][key]["toc"]}
        index["parts"][key]["toc"] = [
            {**listed.get(seg["id"], {"id": seg["id"]}), "rend": seg["rend"], "text": seg["pali"]}
            for chunk in chunks for seg in chunk if seg["rend"] not in ("bodytext", "book")]
    for path, before, data in ((manifest_path, raw, manifest), (index_path, index_raw, index)):
        out = json.dumps(data, ensure_ascii=False, indent=2) + ("\n" if before.endswith("\n") else "")
        if out != before:
            path.write_text(out, "utf-8")


def main():
    unknown = set(sys.argv[1:]) - {"--check"}
    if unknown:  # a mistyped option must not write to the corpus
        sys.exit(f"Unknown option: {' '.join(sorted(unknown))}\nUsage: repair_corpus_2026_12.py [--check]")
    check = "--check" in sys.argv
    table = json.loads(TABLE.read_text("utf-8"))
    manifest = json.loads((WORKS.parent / "manifest.json").read_text("utf-8"))
    contents = {
        w["id"]: {table["toc"].get(w["id"], {}).get(str(e["id"]), e["id"]) for e in w["parts"]["texto"]["toc"] if e["rend"] == "chapter"}
        for w in manifest["groups"]["comentarios"] if w["id"] in PRINTED_BOOKS
    }
    changed = Counter()
    for path in sorted(WORKS.glob("*/*.json")):
        if path.name == "index.json":
            continue
        work = str(path.relative_to(WORKS))[:-5]
        raw = path.read_text("utf-8")
        segs = json.loads(raw)
        edits, whole = table["edits"].get(work, {}), table["set"].get(work, {})
        phrases = table["phrases"].get(work, {})
        for seg in segs:
            before = json.dumps(seg, ensure_ascii=False)
            for key, value in whole.get(str(seg["id"]), {}).items():
                if re.search(r"^(?:\W|\d)*id\W*$|proofread_translation", seg[key]):
                    seg[key] = value
            for key, value in edits.get(str(seg["id"]), {}).items():
                seg[key] = apply_edits(seg[key], value)
            fix_segment(work, seg)
            for key, value in phrases.get(str(seg["id"]), {}).items():
                for old, new in value:
                    seg[key] = seg[key].replace(old, new)
            changed[work] += json.dumps(seg, ensure_ascii=False) != before
        if path.parent.name in PRINTED_BOOKS:
            before = [json.dumps(seg, ensure_ascii=False) for seg in segs]
            segs = repair_headings(path.parent.name, segs, contents[path.parent.name], table["titles"].get(work, {}))
            after = {json.dumps(seg, ensure_ascii=False) for seg in segs}
            changed[work] += sum(old not in after for old in before)
        out = json.dumps(segs, ensure_ascii=False, indent=2) + ("\n" if raw.endswith("\n") else "")
        if out != raw and changed[work] and not check:
            path.write_text(out, "utf-8")
    if not check:
        for work_id in sorted(CONTEMPORARY):
            sync_toc(work_id, table["toc"].get(work_id, {}))
    print(f"{sum(changed.values())} segments {'would change' if check else 'changed'} in {sum(1 for n in changed.values() if n)} files")
    return 1 if check and sum(changed.values()) else 0


if __name__ == "__main__":
    sys.exit(main())
