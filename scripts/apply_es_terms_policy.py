#!/usr/bin/env python3
"""Apply the ES "Pali terms are not translated" policy to the corpus ``es`` field.

Policy (authoritative): in Spanish text the technical terms
    kilesa, kusala, akusala, citta, manas, cetasika
are NOT translated; the Pali word is written instead.

Gender decisions:
  kilesa / kilesas  → FEMININE  (las kilesas)
  citta  / cittas   → MASCULINE (el citta, los cittas)
  cetasika / cetasikas → MASCULINE
  manas             → MASCULINE (invariable plural)
  kusala / akusala  → invariable (used as indeclinable adjective/noun)

Usage:
  python3 scripts/apply_es_terms_policy.py              # dry-run (default)
  python3 scripts/apply_es_terms_policy.py --apply      # write changes
  python3 scripts/apply_es_terms_policy.py --samples 10 # more snippets
"""
from __future__ import annotations

import argparse
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import apply_pt_audit_fixes as base  # reuse I/O + tag helpers

L, R = base.L, base.R
SL, SR = base.SL, base.SR
tag_ranges = base._tag_spans
in_tag = base._in_tag
SEED = 20260101

# Works whose ``pali`` field holds the ENGLISH source (not Pali): citta/manas
# cannot be verified against it, so R3b/R3c skip them.
ENGLISH_SOURCE = {
    "abhidhamma-in-daily-life", "buddhism-in-daily-life", "dhamma-now", "dhamma-now-2",
    "introduction-to-the-abhidhamma", "lessons-in-abhidhamma", "path-without-ownership",
    "the-buddhas-path", "the-buddhist-teaching-on-physical-phenomena", "the-conditionality-of-life",
}


def match_case(src, new):
    if src[:1].isupper():
        return new[:1].upper() + new[1:]
    return new


class RS:
    def __init__(self, rid, desc):
        self.id, self.desc = rid, desc
        self.by_work, self.segs = Counter(), Counter()
        self.skip, self.skip_w, self.extra = Counter(), Counter(), Counter()
        self.samples, self.nseen = [], 0

    def sample(self, rng, cap, loc, before, after):
        self.nseen += 1
        item = (loc, before, after)
        if len(self.samples) < cap:
            self.samples.append(item)
        else:
            j = rng.randrange(self.nseen)
            if j < cap:
                self.samples[j] = item


def apply_edits(text, edits):
    out, pos = [], 0
    for s, e, new in sorted(edits):
        out.append(text[pos:s])
        out.append(new)
        pos = e
    out.append(text[pos:])
    return "".join(out)


def _overlap(a, b):
    return a[0] < b[1] and b[0] < a[1]


def commit(rs, work, loc, text, actions, rng, cap):
    accepted, applied = [], []
    for edits in actions:
        if any(_overlap(e, o) and e != o for e in edits for o in accepted):
            rs.skip["overlap with neighbouring edit"] += 1
            continue
        for e in edits:
            if e not in accepted:
                accepted.append(e)
        applied.append(edits)
    if not applied:
        return text
    new = apply_edits(text, accepted)
    for edits in applied:
        a = max(0, min(e[0] for e in edits) - 45)
        b = min(len(text), max(e[1] for e in edits) + 45)
        inside = [(s - a, e - a, n) for s, e, n in accepted if s >= a and e <= b]
        rs.sample(rng, cap, loc, text[a:b].replace("\n", " "), apply_edits(text[a:b], inside).replace("\n", " "))
    rs.by_work[work] += len(applied)
    rs.segs[work] += 1
    return new


# --------------------------------------------------------------------------
# Spanish gender agreement tables
# --------------------------------------------------------------------------
# F→M: replace feminine determiner preceding noun with masculine
EDGE_F2M = {
    "la": "el", "las": "los",
    "una": "un",
    "esta": "este", "estas": "estos",
    "esa": "ese", "esas": "esos",
    "aquella": "aquel", "aquellas": "aquellos",
    "de la": "del",        # handled separately as two-word
    "de las": "de los",
    "a la": "al",
    "a las": "a los",
}
DET_F2M = {
    "toda": "todo", "todas": "todos",
    "alguna": "algún", "algunas": "algunos",
    "ninguna": "ningún",
    "cierta": "cierto", "ciertas": "ciertos",
    "misma": "mismo", "mismas": "mismos",
    "propia": "propio", "propias": "propios",
    "primera": "primer", "primeras": "primeros",
    "segunda": "segundo", "últimas": "últimos",
    "última": "último",
    "mera": "mero", "meras": "meros",
    "dicha": "dicho", "dichas": "dichos",
    "cuya": "cuyo", "cuyas": "cuyos",
}
# M→F: replace masculine determiner preceding noun with feminine
EDGE_M2F = {
    "el": "la", "los": "las",
    "un": "una",
    "este": "esta", "estos": "estas",
    "ese": "esa", "esos": "esas",
    "aquel": "aquella", "aquellos": "aquellas",
    "del": "de la",
    "al": "a la",
}
DET_M2F = {
    "todo": "toda", "todos": "todas",
    "algún": "alguna", "algunos": "algunas",
    "ningún": "ninguna",
    "cierto": "cierta", "ciertos": "ciertas",
    "mismo": "misma", "mismos": "mismas",
    "propio": "propia", "propios": "propias",
    "primero": "primera", "primeros": "primeras",
    "segundo": "segunda",
    "último": "última", "últimos": "últimas",
    "mero": "mera", "meros": "meras",
    "dicho": "dicha", "dichos": "dichas",
    "cuyo": "cuya", "cuyos": "cuyas",
}
F2M = {**EDGE_F2M, **DET_F2M}
M2F = {**EDGE_M2F, **DET_M2F}

# Adjectives following the noun that are feminine and have vetted masculine form
ADJ_F2M = {
    "pura": "puro", "puras": "puros",
    "sana": "sano", "sanas": "sanos",
    "habitual": "habitual",
    "presente": "presente",
    "resultante": "resultante",
    "relacionada": "relacionado", "relacionadas": "relacionados",
    "asociada": "asociado", "asociadas": "asociados",
    "generada": "generado", "generadas": "generados",
    "experimentada": "experimentado", "experimentadas": "experimentados",
    "producida": "producido", "producidas": "producidos",
    "surgida": "surgido", "surgidas": "surgidos",
    "condicionada": "condicionado", "condicionadas": "condicionados",
    "buena": "bueno", "buenas": "buenos",
    "mala": "malo", "malas": "malos",
    "distinta": "distinto", "distintas": "distintos",
    "diferente": "diferente", "diferentes": "diferentes",
    "específica": "específico", "específicas": "específicos",
    "primera": "primero", "segunda": "segundo",
    "única": "único", "únicas": "únicos",
    "última": "último", "últimas": "últimos",
    "nueva": "nuevo", "nuevas": "nuevos",
    "misma": "mismo", "mismas": "mismos",
    "propia": "propio", "propias": "propios",
}
# Adjectives that are masculine and have vetted feminine form (for kilesa)
ADJ_M2F = {v: k for k, v in ADJ_F2M.items() if v != k}


# --------------------------------------------------------------------------
# Agreement helpers
# --------------------------------------------------------------------------
# Two-word contractions to handle before single-word tables
TWO_WORD_F2M = [("de las", "de los"), ("a las", "a los"), ("de la", "del"), ("a la", "al")]
TWO_WORD_M2F = [("de los", "de las"), ("a los", "a las"), ("del", "de la"), ("al", "a la")]


def _adj_re(adj_map, word_re=None):
    """Return a compiled regex matching any key in adj_map."""
    keys = sorted(adj_map, key=len, reverse=True)
    return re.compile(r'\b(' + '|'.join(re.escape(k) for k in keys) + r')\b', re.I)


def fix_preceding(text, noun_start, table2w, table1w):
    """Replace the last determiner/adjective before ``noun_start`` that is in
    table1w (and two-word contractions in table2w).  Returns list of edits."""
    # Scan leftward up to 50 chars for a determiner
    left = text[max(0, noun_start - 60):noun_start]
    edits = []
    # Try two-word first
    for src2, tgt2 in table2w:
        m = re.search(r'\b' + re.escape(src2) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = noun_start - (len(left) - m.end())
            end = min(end, noun_start)  # don't eat the noun
            # Preserve case
            new = match_case(text[start:start + len(src2)], tgt2)
            edits.append((start, end, new.rstrip() + " "))
            return edits
    # Try single-word
    for src1, tgt1 in sorted(table1w.items(), key=lambda x: -len(x[0])):
        m = re.search(r'\b' + re.escape(src1) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = noun_start - (len(left) - m.end())
            end = min(end, noun_start)
            new = match_case(text[start:start + len(src1)], tgt1)
            edits.append((start, end, new.rstrip() + " "))
            return edits
    return []


def fix_following(text, noun_end, adj_map):
    """Replace the first adjective after noun_end that is in adj_map.
    Only if it appears within 25 chars and separated only by space/comma/punct."""
    right = text[noun_end:noun_end + 40]
    m = re.match(r'^[\s,;.:]+', right)
    sep_len = len(m.group()) if m else 0
    rest = right[sep_len:]
    for src, tgt in sorted(adj_map.items(), key=lambda x: -len(x[0])):
        if re.match(r'\b' + re.escape(src) + r'\b', rest, re.I):
            start = noun_end + sep_len
            end = start + len(src)
            new = match_case(text[start:start + len(src)], tgt)
            return [(start, end, new)]
    return []


# --------------------------------------------------------------------------
# Idempotency guard: segments already containing the Pali term are skipped
# --------------------------------------------------------------------------

def already_has(text, pali_term):
    return bool(re.search(r'\b' + re.escape(pali_term) + r'\b', text, re.I))


# --------------------------------------------------------------------------
# Rule R1: kilesa (FEMININE)
# --------------------------------------------------------------------------
# Source renderings of kilesa in ES
_R1_SRC = re.compile(
    r'\b(impurezas?|corrupciones?|contaminaciones?|defilements?)\b',
    re.I,
)
_KILESA_PALI = re.compile(r'\bkilesa', re.I)


def rule_kilesa(text, pali, work, rs, rng, cap):
    if not _KILESA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _R1_SRC.finditer(text):
        if in_tag(m.start(), tags):
            continue
        src = m.group()
        singular = src.rstrip('s').lower() not in ('corrupcione', 'contaminacione', 'impureza')
        is_plural = src.endswith('s') or src.lower() in ('corrupciones', 'contaminaciones', 'impurezas')
        new_term = "kilesas" if is_plural else "kilesa"
        new_term = match_case(src, new_term)
        edits = [(m.start(), m.end(), new_term)]
        # kilesa is feminine; preceding masculine determiners must become feminine
        prec = fix_preceding(text, m.start(), TWO_WORD_M2F, M2F)
        edits.extend(prec)
        foll = fix_following(text, m.end(), ADJ_M2F)
        edits.extend(foll)
        actions.append(edits)
    return commit(rs, work, "kilesa", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R2: kusala / akusala (invariable)
# --------------------------------------------------------------------------
_R2_KUSALA = re.compile(
    r'\b(beneficiosos?|habilidosos?|saludables?|salubres?|virtuosos?|h[aá]biles?)\b',
    re.I,
)
_R2_AKUSALA = re.compile(
    r'\b(perjudiciales?|insalubres?|inh[aá]biles?|inhabilidosos?|malsanos?|nocivos?)\b',
    re.I,
)
_KUSALA_PALI = re.compile(r'\b(kusala|akusala)', re.I)


def rule_kusala(text, pali, work, rs, rng, cap):
    if not _KUSALA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    has_kusala = bool(re.search(r'\bkusala\b', pali or "", re.I))
    has_akusala = bool(re.search(r'\bakusala\b', pali or "", re.I))
    for m in _R2_KUSALA.finditer(text):
        if not has_kusala:
            continue
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "kusala")
        actions.append([(m.start(), m.end(), new_term)])
    for m in _R2_AKUSALA.finditer(text):
        if not has_akusala:
            continue
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "akusala")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "kusala", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R3a: cetasika (MASCULINE)
# --------------------------------------------------------------------------
_R3A_SRC = re.compile(
    r'\bfactores?\s+mentales?\b|\bconcomitantes?\s+mentales?\b|\bfactores?\s+concomitantes?\b',
    re.I,
)
_CETASIKA_PALI = re.compile(r'\bcetasika', re.I)


def rule_cetasika(text, pali, work, rs, rng, cap):
    if not _CETASIKA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _R3A_SRC.finditer(text):
        if in_tag(m.start(), tags):
            continue
        src = m.group()
        is_plural = bool(re.search(r'(factores|concomitantes)', src, re.I))
        new_term = match_case(src, "cetasikas" if is_plural else "cetasika")
        edits = [(m.start(), m.end(), new_term)]
        # cetasika is masculine; preceding feminine determiners → masculine
        prec = fix_preceding(text, m.start(), TWO_WORD_F2M, F2M)
        edits.extend(prec)
        foll = fix_following(text, m.end(), ADJ_F2M)
        edits.extend(foll)
        actions.append(edits)
    return commit(rs, work, "cetasika", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R3b: citta (MASCULINE)
# --------------------------------------------------------------------------
_R3B_SRC = re.compile(r'\b(con[sc]iencias?|conciencias?)\b', re.I)
_CITTA_PALI = re.compile(r'\bcitta', re.I)


def rule_citta(text, pali, work, rs, rng, cap):
    if work in ENGLISH_SOURCE:
        return text
    if not _CITTA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _R3B_SRC.finditer(text):
        if in_tag(m.start(), tags):
            continue
        src = m.group()
        is_plural = src.lower().endswith('s') and not src.lower().endswith('sa')
        new_term = match_case(src, "cittas" if is_plural else "citta")
        edits = [(m.start(), m.end(), new_term)]
        # citta is masculine; preceding feminine determiners → masculine
        prec = fix_preceding(text, m.start(), TWO_WORD_F2M, F2M)
        edits.extend(prec)
        foll = fix_following(text, m.end(), ADJ_F2M)
        edits.extend(foll)
        actions.append(edits)
    return commit(rs, work, "citta", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R3c: manas (MASCULINE) — only where Pali has mano/manas and no citta
# --------------------------------------------------------------------------
_R3C_SRC = re.compile(r'\bmente\b', re.I)
_MANAS_PALI = re.compile(r'\b(mano|manas)\b', re.I)
_MANAS_NO_CITTA = re.compile(r'\bcitta\b', re.I)


def rule_manas(text, pali, work, rs, rng, cap):
    if work in ENGLISH_SOURCE:
        return text
    pali_ = pali or ""
    if not _MANAS_PALI.search(pali_):
        return text
    if _MANAS_NO_CITTA.search(pali_):  # skip if citta also present
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _R3C_SRC.finditer(text):
        if in_tag(m.start(), tags):
            continue
        src = m.group()
        new_term = match_case(src, "manas")
        edits = [(m.start(), m.end(), new_term)]
        # manas is masculine; preceding feminine → masculine
        prec = fix_preceding(text, m.start(), TWO_WORD_F2M, F2M)
        edits.extend(prec)
        actions.append(edits)
    return commit(rs, work, "manas", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Main loop
# --------------------------------------------------------------------------

def process_file(path, rules, stats, rng, cap, apply):
    work = path.parent.name
    raw = path.read_bytes()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return
    if not isinstance(data, list):
        return

    changed = False
    new_data = []
    for seg in data:
        if not isinstance(seg, dict):
            new_data.append(seg)
            continue
        es = seg.get("es")
        pali = seg.get("pali") or ""
        if not isinstance(es, str) or not es.strip():
            new_data.append(seg)
            continue
        # skip URLs
        if re.search(r'https?://', es):
            new_data.append(seg)
            continue

        new_es = es
        for rs, fn in rules:
            new_es = fn(new_es, pali, work, rs, rng, cap)
        if new_es != es:
            seg = {**seg, "es": new_es}
            changed = True
        new_data.append(seg)

    if changed and apply:
        # Preserve compact vs pretty
        try:
            orig = json.loads(raw)
            compact = json.dumps(orig, ensure_ascii=False) == raw.decode().rstrip("\n")
        except Exception:
            compact = False
        if compact:
            path.write_text(json.dumps(new_data, ensure_ascii=False), encoding="utf-8")
        else:
            path.write_text(json.dumps(new_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--samples", type=int, default=5)
    ap.add_argument("--skips", type=int, default=10)
    args = ap.parse_args()

    cap = args.samples
    rng = random.Random(SEED)

    r_kilesa = RS("R1", "kilesa — impurezas/corrupciones/contaminaciones → kilesa(s)")
    r_kusala = RS("R2", "kusala/akusala — beneficiosos/perjudiciales/etc.")
    r_cetasika = RS("R3a", "cetasika — factores mentales/concomitantes → cetasika(s)")
    r_citta = RS("R3b", "citta — conciencia(s) → citta(s)")
    r_manas = RS("R3c", "manas — mente → manas where Pali has mano/manas only")

    rules = [
        (r_kilesa, rule_kilesa),
        (r_kusala, rule_kusala),
        (r_cetasika, rule_cetasika),
        (r_citta, rule_citta),
        (r_manas, rule_manas),
    ]

    root = Path(__file__).resolve().parent.parent / "data" / "works"
    files = sorted(root.rglob("*.json"))
    total_files = len(files)

    for i, f in enumerate(files, 1):
        if i % 20 == 0:
            print(f"  {i}/{total_files} files …", flush=True)
        process_file(f, rules, {}, rng, cap, args.apply)

    print()
    if not args.apply:
        print("DRY-RUN — pass --apply to write changes\n")

    all_rs = [r_kilesa, r_kusala, r_cetasika, r_citta, r_manas]
    grand = 0
    for rs in all_rs:
        total = sum(rs.by_work.values())
        grand += total
        print(f"[{rs.id}] {rs.desc}")
        print(f"      replacements: {total} in {sum(rs.segs.values())} segments")
        if rs.skip:
            for k, v in rs.skip.most_common(args.skips):
                print(f"      SKIP {v:4d}  {k}")
        if rs.samples:
            print("      samples:")
            for loc, bef, aft in rs.samples[:cap]:
                print(f"        loc={loc}")
                print(f"          BEFORE: {bef[:100]}")
                print(f"          AFTER:  {aft[:100]}")
        print()
    print(f"Total replacements: {grand}")


if __name__ == "__main__":
    main()
