#!/usr/bin/env python3
"""Apply the "on-hold" Pāli policy terms to PT and ES corpus fields.

Policy: the following terms are NOT translated in PT or ES:
  sahajāta, sappaṭigha, pīti, paṭiccasamuppāda

Each rule is gated on the ``pali`` field confirming the term is present.

Usage:
  python3 scripts/apply_onhold_terms_policy.py              # dry-run (default)
  python3 scripts/apply_onhold_terms_policy.py --apply      # write changes
  python3 scripts/apply_onhold_terms_policy.py --samples 10 # more snippets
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
import apply_pt_audit_fixes as base

L, R = base.L, base.R
SL, SR = base.SL, base.SR
tag_ranges = base._tag_spans
in_tag = base._in_tag
SEED = 20260101


def match_case(src, new):
    if src[:1].isupper():
        return new[:1].upper() + new[1:]
    return new


class RS:
    def __init__(self, rid, desc):
        self.id, self.desc = rid, desc
        self.by_work, self.segs = Counter(), Counter()
        self.skip = Counter()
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
# Shared determiner tables (M→F, for masculine source translations of
# feminine Pāli terms: pīti is feminine in Pāli)
# --------------------------------------------------------------------------
# PT: masculine article/determiner → feminine (for pīti, which is feminine)
PT_M2F = {
    "o": "a", "os": "as",
    "um": "uma", "uns": "umas",
    "este": "esta", "estes": "estas",
    "esse": "essa", "esses": "essas",
    "aquele": "aquela", "aqueles": "aquelas",
    "do": "da", "dos": "das",
    "ao": "à", "aos": "às",
    "pelo": "pela", "pelos": "pelas",
    "no": "na", "nos": "nas",
    "àquele": "àquela", "àqueles": "àquelas",
    "daquele": "daquela", "daqueles": "daquelas",
    "naquele": "naquela", "naqueles": "naquelas",
    "todo": "toda", "todos": "todas",
    "algum": "alguma", "alguns": "algumas",
    "nenhum": "nenhuma",
    "certo": "certa", "certos": "certas",
    "mesmo": "mesma", "mesmos": "mesmas",
    "próprio": "própria", "próprios": "próprias",
    "primeiro": "primeira", "primeiros": "primeiras",
    "último": "último",
}
# Two-word contractions for PT M→F
PT_TWO_M2F = [("dos", "das"), ("do", "da"), ("ao", "à"), ("pelo", "pela"), ("no", "na")]

# ES: masculine article/determiner → feminine (for pīti, which is feminine)
ES_M2F = {
    "el": "la", "los": "las",
    "un": "una",
    "este": "esta", "estos": "estas",
    "ese": "esa", "esos": "esas",
    "aquel": "aquella", "aquellos": "aquellas",
    "del": "de la",
    "al": "a la",
    "todo": "toda", "todos": "todas",
    "algún": "alguna", "algunos": "algunas",
    "ningún": "ninguna",
    "cierto": "cierta", "ciertos": "ciertas",
    "mismo": "misma", "mismos": "mismas",
    "propio": "propia", "propios": "propias",
    "dicho": "dicha", "dichos": "dichas",
}
ES_TWO_M2F = [("de los", "de las"), ("a los", "a las"), ("del", "de la"), ("al", "a la")]


def fix_preceding_pt(text, noun_start, table2w, table1w):
    """Replace the last determiner before noun_start (PT)."""
    left = text[max(0, noun_start - 60):noun_start]
    for src2, tgt2 in table2w:
        m = re.search(r'\b' + re.escape(src2) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = min(noun_start - (len(left) - m.end()), noun_start)
            new = match_case(text[start:start + len(src2)], tgt2)
            return [(start, end, new.rstrip() + " ")]
    for src1, tgt1 in sorted(table1w.items(), key=lambda x: -len(x[0])):
        m = re.search(r'\b' + re.escape(src1) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = min(noun_start - (len(left) - m.end()), noun_start)
            new = match_case(text[start:start + len(src1)], tgt1)
            return [(start, end, new.rstrip() + " ")]
    return []


def fix_preceding_es(text, noun_start, table2w, table1w):
    """Replace the last determiner before noun_start (ES)."""
    left = text[max(0, noun_start - 60):noun_start]
    for src2, tgt2 in table2w:
        m = re.search(r'\b' + re.escape(src2) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = min(noun_start - (len(left) - m.end()), noun_start)
            new = match_case(text[start:start + len(src2)], tgt2)
            return [(start, end, new.rstrip() + " ")]
    for src1, tgt1 in sorted(table1w.items(), key=lambda x: -len(x[0])):
        m = re.search(r'\b' + re.escape(src1) + r'\s*$', left, re.I)
        if m:
            start = noun_start - (len(left) - m.start())
            end = min(noun_start - (len(left) - m.end()), noun_start)
            new = match_case(text[start:start + len(src1)], tgt1)
            return [(start, end, new.rstrip() + " ")]
    return []


# --------------------------------------------------------------------------
# Rule R1: sahajāta (invariable in PT/ES — no gender correction needed,
# appears almost always in enumeration lists without articles)
# --------------------------------------------------------------------------
_SAH_PALI = re.compile(r'\bsahajāta\b', re.I)

_SAH_PT = re.compile(
    r'\b(co[- ]?nascimento|co[- ]?nascença|co[- ]?nascente|co[- ]?nascida|co[- ]?nascido'
    r'|conascido|conascida|conascên[a-z]+)\b',
    re.I,
)
_SAH_ES = re.compile(
    r'\b(conascencia|conascimiento|co[- ]?nacimiento|co[- ]?nacida|co[- ]?nacido'
    r'|co[- ]?naciente|co[- ]?nacientes)\b',
    re.I,
)


def _already_has_gloss(text, end, pali_term):
    """Return True if pali_term appears as a parenthetical gloss within 20 chars of end."""
    after = text[end:end + len(pali_term) + 20]
    # pali_term[:10] covers enough to avoid false positives
    return bool(re.search(r'[\(\[]' + re.escape(pali_term[:10]), after))


def _term_before(text, start, pali_term, window=80):
    """Return True if pali_term appears in text[start-window:start]."""
    snippet = text[max(0, start - window):start]
    return bool(re.search(re.escape(pali_term), snippet, re.I))


def rule_sahajata_pt(text, pali, work, rs, rng, cap):
    if not _SAH_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _SAH_PT.finditer(text):
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "sahajāta")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "sahajāta/pt", text, actions, rng, cap)


def rule_sahajata_es(text, pali, work, rs, rng, cap):
    if not _SAH_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _SAH_ES.finditer(text):
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "sahajāta")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "sahajāta/es", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R2: sappaṭigha (invariable — appears in fixed phrases)
# --------------------------------------------------------------------------
_SAPP_PALI = re.compile(r'\bsappaṭigha\b', re.I)
_SAPP_PT = re.compile(r'\bcom impacto\b', re.I)
_SAPP_ES = re.compile(r'\bcon impacto\b', re.I)


def rule_sappatigha_pt(text, pali, work, rs, rng, cap):
    if not _SAPP_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _SAPP_PT.finditer(text):
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "sappaṭigha")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "sappaṭigha/pt", text, actions, rng, cap)


def rule_sappatigha_es(text, pali, work, rs, rng, cap):
    if not _SAPP_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _SAPP_ES.finditer(text):
        if in_tag(m.start(), tags):
            continue
        new_term = match_case(m.group(), "sappaṭigha")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "sappaṭigha/es", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R3: pīti (FEMININE in Pāli; fix preceding masculine determiners)
# PT sources: êxtase (m), arrebatamento (m), júbilo (m) → pīti (f.)
# ES sources: arrobamiento (m), éxtasis (m), regocijo (m), júbilo (m) → pīti (f.)
# --------------------------------------------------------------------------
_PITI_PALI = re.compile(r'\bpīti\b', re.I)

_PITI_PT = re.compile(r'\b(êxtase|arrebatamento|júbilo)\b', re.I)
_PITI_ES = re.compile(r'\b(arrobamiento|éxtasis|extasis|regocijo|júbilo|jubilo)\b', re.I)


# Past-participle/adjective following pīti — masculine → feminine (PT)
_ADJ_FOLLOW_PT_M2F = {
    "associado": "associada", "associados": "associadas",
    "acompanhado": "acompanhada", "acompanhados": "acompanhadas",
    "relacionado": "relacionada", "relacionados": "relacionadas",
    "condicionado": "condicionada", "condicionados": "condicionadas",
    "surgido": "surgida", "surgidos": "surgidas",
    "presente": "presente", "ausente": "ausente",
    "puro": "pura", "puros": "puras",
    "intenso": "intensa", "intensos": "intensas",
    "grande": "grande", "grandes": "grandes",
    "forte": "forte", "fortes": "fortes",
}


def fix_following_pt(text, noun_end, adj_map):
    """Replace the first adjective after noun_end if in adj_map."""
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


def rule_piti_pt(text, pali, work, rs, rng, cap):
    if not _PITI_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _PITI_PT.finditer(text):
        if in_tag(m.start(), tags):
            continue
        # Skip if immediately followed by "(pīti)" — already has the gloss
        if _already_has_gloss(text, m.end(), "pīti"):
            continue
        new_term = match_case(m.group(), "pīti")
        edits = [(m.start(), m.end(), new_term)]
        # pīti is feminine; preceding masculine determiners → feminine
        prec = fix_preceding_pt(text, m.start(), PT_TWO_M2F, PT_M2F)
        edits.extend(prec)
        # fix following adjective
        foll = fix_following_pt(text, m.end(), _ADJ_FOLLOW_PT_M2F)
        edits.extend(foll)
        actions.append(edits)
    return commit(rs, work, "pīti/pt", text, actions, rng, cap)


def rule_piti_es(text, pali, work, rs, rng, cap):
    if not _PITI_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _PITI_ES.finditer(text):
        if in_tag(m.start(), tags):
            continue
        # Skip if immediately followed by "(pīti)" — already has the gloss
        if _already_has_gloss(text, m.end(), "pīti"):
            continue
        new_term = match_case(m.group(), "pīti")
        edits = [(m.start(), m.end(), new_term)]
        # pīti is feminine; preceding masculine determiners → feminine
        prec = fix_preceding_es(text, m.start(), ES_TWO_M2F, ES_M2F)
        edits.extend(prec)
        actions.append(edits)
    return commit(rs, work, "pīti/es", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Rule R4: paṭiccasamuppāda (masculine; appears in explanatory prose)
# --------------------------------------------------------------------------
_PATICCA_PALI = re.compile(r'\bpaṭiccasamuppāda\b', re.I)

_PATICCA_PT = re.compile(
    r'(originação dependente|origin[aç]ção dependente|surgimento condicionado'
    r'|surgimento dependente|origem dependente)',
    re.I,
)
_PATICCA_ES = re.compile(
    r'(surgimiento dependiente|surgimiento condicionado|originación dependiente'
    r'|origen dependiente)',
    re.I,
)


def rule_paticca_pt(text, pali, work, rs, rng, cap):
    if not _PATICCA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _PATICCA_PT.finditer(text):
        if in_tag(m.start(), tags):
            continue
        # Skip if paṭiccasamuppāda already appears just before (title context)
        if _term_before(text, m.start(), "paṭiccasamuppāda", window=100):
            continue
        # Skip if immediately followed by "(paṭiccasamuppāda)" — already has gloss
        if _already_has_gloss(text, m.end(), "paṭiccasamuppāda"):
            continue
        new_term = match_case(m.group(), "paṭiccasamuppāda")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "paṭiccasamuppāda/pt", text, actions, rng, cap)


def rule_paticca_es(text, pali, work, rs, rng, cap):
    if not _PATICCA_PALI.search(pali or ""):
        return text
    tags = tag_ranges(text)
    actions = []
    for m in _PATICCA_ES.finditer(text):
        if in_tag(m.start(), tags):
            continue
        # Skip if paṭiccasamuppāda already appears just before (title context)
        if _term_before(text, m.start(), "paṭiccasamuppāda", window=100):
            continue
        # Skip if immediately followed by "(paṭiccasamuppāda)" — already has gloss
        if _already_has_gloss(text, m.end(), "paṭiccasamuppāda"):
            continue
        new_term = match_case(m.group(), "paṭiccasamuppāda")
        actions.append([(m.start(), m.end(), new_term)])
    return commit(rs, work, "paṭiccasamuppāda/es", text, actions, rng, cap)


# --------------------------------------------------------------------------
# Main loop
# --------------------------------------------------------------------------

def process_file(path, pt_rules, es_rules, rng, cap, apply):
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
        pali = seg.get("pali") or ""

        new_seg = dict(seg)

        # Apply PT rules
        pt = seg.get("pt")
        if isinstance(pt, str) and pt.strip() and not re.search(r'https?://', pt):
            new_pt = pt
            for rs, fn in pt_rules:
                new_pt = fn(new_pt, pali, work, rs, rng, cap)
            if new_pt != pt:
                new_seg["pt"] = new_pt
                changed = True

        # Apply ES rules
        es = seg.get("es")
        if isinstance(es, str) and es.strip() and not re.search(r'https?://', es):
            new_es = es
            for rs, fn in es_rules:
                new_es = fn(new_es, pali, work, rs, rng, cap)
            if new_es != es:
                new_seg["es"] = new_es
                changed = True

        new_data.append(new_seg)

    if changed and apply:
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

    r_sah_pt = RS("R1a", "sahajāta/PT — co-nascimento/conascido → sahajāta")
    r_sah_es = RS("R1b", "sahajāta/ES — conascencia/co-nacido → sahajāta")
    r_sapp_pt = RS("R2a", "sappaṭigha/PT — com impacto → sappaṭigha")
    r_sapp_es = RS("R2b", "sappaṭigha/ES — con impacto → sappaṭigha")
    r_piti_pt = RS("R3a", "pīti/PT — êxtase/arrebatamento/júbilo → pīti")
    r_piti_es = RS("R3b", "pīti/ES — arrobamiento/éxtasis/regocijo/júbilo → pīti")
    r_pat_pt = RS("R4a", "paṭiccasamuppāda/PT — originação/surgimento dependente → paṭiccasamuppāda")
    r_pat_es = RS("R4b", "paṭiccasamuppāda/ES — surgimiento/originación dependiente → paṭiccasamuppāda")

    pt_rules = [
        (r_sah_pt, rule_sahajata_pt),
        (r_sapp_pt, rule_sappatigha_pt),
        (r_piti_pt, rule_piti_pt),
        (r_pat_pt, rule_paticca_pt),
    ]
    es_rules = [
        (r_sah_es, rule_sahajata_es),
        (r_sapp_es, rule_sappatigha_es),
        (r_piti_es, rule_piti_es),
        (r_pat_es, rule_paticca_es),
    ]

    root = Path(__file__).resolve().parent.parent / "data" / "works"
    files = sorted(root.rglob("*.json"))
    total_files = len(files)

    for i, f in enumerate(files, 1):
        if i % 20 == 0:
            print(f"  {i}/{total_files} files …", flush=True)
        process_file(f, pt_rules, es_rules, rng, cap, args.apply)

    print()
    if not args.apply:
        print("DRY-RUN — pass --apply to write changes\n")

    all_rs = [r_sah_pt, r_sah_es, r_sapp_pt, r_sapp_es,
              r_piti_pt, r_piti_es, r_pat_pt, r_pat_es]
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
