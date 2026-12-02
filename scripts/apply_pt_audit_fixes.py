#!/usr/bin/env python3
"""Apply a vetted list of Portuguese (PT-BR) corrections found by the PT audit.

Scope (data/ only):
  * corpus     data/works/<work>/<part>.json   -- ONLY the ``pt`` field of segments
  * G          data/dictionary/pali_core.json  -- sense ``pt`` fields only
  * H          data/srs/vocabulary.json        -- duplicate card id + usage-text fixes
  * I          data/srs/abhidhamma_cards.json  -- PT "não-ódio" -> "não-aversão"
  * J          data/dictionary/vocabulary_blocks.md -- three doctrinal facts

Usage:
  python3 scripts/apply_pt_audit_fixes.py              # dry-run (default)
  python3 scripts/apply_pt_audit_fixes.py --dry-run    # same, explicit
  python3 scripts/apply_pt_audit_fixes.py --apply      # write the changes
  python3 scripts/apply_pt_audit_fixes.py --samples 20 # more before/after snippets

Design notes
  * Idempotent: every rule's output can no longer match the rule's own pattern,
    so a second run reports zero changes and rewrites nothing.
  * A file is rewritten only if something changed; its exact serialization
    (``indent=2`` for most corpus files, compact separators for 37 of them,
    plus trailing-newline state) is detected per file and preserved. If a file does not round-trip byte-for-byte the script
    aborts instead of producing noisy diffs.
  * Regexes use Unicode-aware lookarounds and never touch text inside HTML
    tags. Rules marked ``skip_http`` also skip any segment containing "http".
  * Rule A restores the preposition/article "a" that the original mangling
    (``a <word>er`` -> ``<word>endo``) swallowed: "em relação qualquendo" was
    "em relação a qualquer", "é mulhendo" was "é a mulher", etc. A bare
    ``qualquendo -> qualquer`` would leave ungrammatical PT ("em relação
    qualquer objeto").
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKS_DIR = ROOT / "data" / "works"

L = r"(?<![\wÀ-ÿ])"
R = r"(?![\wÀ-ÿ])"
# Strict boundaries: also reject hyphen/apostrophe neighbours (PT enclitics such as "ajudá-los").
SL = r"(?<![\w'’\-])"
SR = r"(?![\w'’\-])"
TAG_RE = re.compile(r"<[^>]*>")


# --------------------------------------------------------------------------
# Rule machinery (corpus ``pt`` field)
# --------------------------------------------------------------------------
class Rule:
    def __init__(self, rid, desc, pattern, repl, skip_http=False, pali_filter=None, flags=0):
        self.id = rid
        self.desc = desc
        self.rx = re.compile(pattern, flags)
        self.repl = repl
        self.skip_http = skip_http
        self.pali_filter = pali_filter
        self.by_work = Counter()      # replacements per work
        self.segs_by_work = Counter() # segments changed per work
        self.skipped = Counter()      # guarded matches left alone, per work
        self.samples = []             # (location, before, after)


def _tag_spans(text):
    return [(m.start(), m.end()) for m in TAG_RE.finditer(text)] if "<" in text else []


def _in_tag(pos, spans):
    return any(a <= pos < b for a, b in spans)


def _cap(word):
    return word[:1].upper() + word[1:]


def _sentence_initial(prefix):
    """True if a match preceded by ``prefix`` starts a sentence (or a numbered item)."""
    if prefix == "" or prefix.strip() == "":
        return True
    if re.match(r"^\s*(?:(?:\d+[a-z]?[.\-–]*|\(\w+\)|[\[(]\d+[\])])\s*)+$", prefix):
        return True  # "10. ", "(a) ", "102. (Ka) ", ...
    if re.search(r"[.?!…][\"”’»)\]]*\s+$", prefix):
        return True
    if re.search(r"(?:^|[.?!:]\s)[\"“‘']$", prefix):
        return True
    return False


def restore_a(core):
    """Replacement factory: ``X`` (mangled) -> ``a <core>`` / ``A <core>``."""

    def repl(m):
        text = m.string
        prefix = text[: m.start()]
        if re.search(r"(?:^|[^\wÀ-ÿ])[aAà] $", prefix):
            return core  # article already present (never observed)
        c = core(m) if callable(core) else core
        if _sentence_initial(prefix):
            return "A " + c
        return "a " + c

    return repl


def qual_repl(m):
    text = m.string
    prefix = text[: m.start()]
    stem = "quaisquer" if m.group(1) in ("is",) else "qualquer"
    if re.search(r"(?:^|[^\wÀ-ÿ])[aAà] $", prefix):
        return stem
    return ("A " if _sentence_initial(prefix) else "a ") + stem


def case_map(mapping):
    def repl(m):
        return mapping[m.group(0)]
    return repl


def la_repl(m):
    """Spanish article 'la' -> PT 'a', unless the next token looks Pāli/Latin."""
    text = m.string
    # The match includes the trailing space, so the next token starts at m.end().
    tok = re.match(r"[\wÀ-ÿĀ-ſḀ-ỿ]+", text[m.end():])
    if tok is None or re.search(r"[āīūṃṅñṇṭḍḷṛṣśḥ]", tok.group(0)):
        return None  # skipped
    return "a "


def asa_filter(seg):
    pali = (seg.get("pali") or "").lower()
    return "asaññasatt" in pali or "asaññabhav" in pali


def build_rules():
    r = []
    add = lambda *a, **k: r.append(Rule(*a, **k))

    # ---- A. mechanical corruptions (swallowed "a " restored) -------------
    add("A1", "qualquendo/quaisquendo -> (a) qualquer/quaisquer",
        L + r"[Qq]ua(l|is)quendo" + R, qual_repl)
    add("A2", "mulhendo -> (a) mulher", L + r"mulhendo" + R, restore_a("mulher"))
    add("A3", "lídendo -> (a) líder", L + r"lídendo" + R, restore_a("líder"))
    add("A4", "tivendo -> (a) tiver", L + r"tivendo" + R, restore_a("tiver"))
    add("A5", "supendo -> (a) super", L + r"supendo" + R, restore_a("super"))
    add("A6", "sequendo -> (a) sequer", L + r"sequendo" + R, restore_a("sequer"))
    add("A7", "nenhoutro/nenhoutra -> nenhum outro/nenhuma outra",
        L + r"[Nn]enhout(?:ro|ra)" + R,
        case_map({"nenhoutro": "nenhum outro", "nenhoutra": "nenhuma outra",
                  "Nenhoutro": "Nenhum outro", "Nenhoutra": "Nenhuma outra"}))
    add("A8", "algoutro(s)/algoutra(s) -> algum(ns) outro(s)/alguma(s) outra(s)",
        L + r"[Aa]lgout(?:ros?|ras?)" + R,
        case_map({"algoutro": "algum outro", "algoutros": "alguns outros",
                  "algoutra": "alguma outra", "algoutras": "algumas outras",
                  "Algoutro": "Algum outro", "Algoutros": "Alguns outros",
                  "Algoutra": "Alguma outra", "Algoutras": "Algumas outras"}))

    # ---- F. single-segment fixes (run before B so F3 is reported on its own)
    add("F1", "'olho'amp; quanto -> 'olho' quanto", r"'olho'amp; quanto", "'olho' quanto")
    add("F2", "por isso isso foi dito -> por isso foi dito", r"por isso isso foi dito", "por isso foi dito")
    add("F3", "Ao realizar la prática -> Ao realizar a prática", r"Ao realizar la prática", "Ao realizar a prática")
    add("F4", "Estais benéfico (anāmaya)? -> Estais saudável (anāmaya)?",
        r"Estais benéfico \(anāmaya\)\?", "Estais saudável (anāmaya)?")

    # ---- B. English / Spanish leaks ---------------------------------------
    add("B1", "Opponent -> Oponente", L + r"Opponent" + R, "Oponente")
    add("B2", "Origenação -> Originação", L + r"Origenação" + R, "Originação")
    add("B3", "elements -> elementos", L + r"elements" + R, "elementos")
    add("B4", "states -> estados", L + r"states" + R, "estados")
    add("B5", "But -> Mas", L + r"But" + R, "Mas")
    add("B6", "Spanish 'la' -> 'a' (guarded: next token not Pāli-looking)",
        r"(?<![\w'’\-])la(?![\w'’\-]) (?=[a-záéíóúãõçê]{3,})", la_repl)
    add("B7", "Spanish 'del' -> 'do'", SL + r"del" + SR, "do")
    add("B8", "Spanish 'hay' -> 'há'", SL + r"hay" + SR, "há")
    add("B9", "Spanish 'los' -> 'os'", SL + r"los" + SR, "os")
    add("B10", "carmas -> kammas", SL + r"carmas" + SR, "kammas")

    # ---- C. spelling -------------------------------------------------------
    add("C1", "Habil/habil -> Hábil/hábil", L + r"([Hh])abil" + R,
        lambda m: m.group(1) + "ábil", skip_http=True)
    add("C2", "supermundan* -> supramundan*", L + r"([Ss]up)er(mundan(?:o|a|os|as))" + R,
        lambda m: m.group(1) + "ra" + m.group(2), skip_http=True)
    add("C3", "aeon(s)/Aeon(s) -> éon(s)/Éon(s)", L + r"([Aa])eon(s?)" + R,
        lambda m: ("É" if m.group(1) == "A" else "é") + "on" + m.group(2), skip_http=True)
    add("C4", "píxel -> pixel", L + r"píxel" + R, "pixel", skip_http=True)
    add("C5", "(mega)píxeis -> (mega)pixels", L + r"(mega)?píxeis" + R,
        lambda m: (m.group(1) or "") + "pixels", skip_http=True)
    add("C6", "Sakavadi -> Sakavādī", L + r"Sakavadi" + R, "Sakavādī", skip_http=True)
    add("C7", "Paravadi -> Paravādī", L + r"Paravadi" + R, "Paravādī", skip_http=True)
    add("C8", "Theravadin(s) -> Theravādin(s)", L + r"Theravadin(?=s?(?![\wÀ-ÿ]))", "Theravādin",
        skip_http=True)
    nirvana_map = {"nirvanas": "nibbānas", "Nirvanas": "Nibbānas", "nirvana": "nibbāna", "Nirvana": "Nibbāna"}
    add("C9", "nirvanas/Nirvanas/nirvana (standalone) -> nibbānas/Nibbānas/nibbāna",
        L + r"[nN]irvanas?" + R, case_map(nirvana_map), skip_http=True)

    # ---- D. Pāli diacritics (case-sensitive, whole words) ------------------
    for rid, a, b in [("D1", "jhana", "jhāna"), ("D2", "jhanas", "jhānas"), ("D3", "Jhana", "Jhāna"),
                      ("D4", "parinibbana", "parinibbāna"), ("D5", "vipassana", "vipassanā"),
                      ("D6", "Patthana", "Paṭṭhāna"), ("D7", "bhavanga", "bhavaṅga"),
                      ("D8", "rupa", "rūpa"), ("D9", "rupas", "rūpas")]:
        add(rid, f"{a} -> {b}", L + re.escape(a) + R, b, skip_http=True)

    # ---- E. terminology -----------------------------------------------------
    add("E1", "Delusão/delusão/delusões -> Ilusão/ilusão/ilusões (incl. (não-)delusão)",
        L + r"([Dd])elus(ão|ões)" + R, lambda m: ("I" if m.group(1) == "D" else "i") + "lus" + m.group(2))
    for rid, a, b in [("E2", "seres inconscientes", "seres sem percepção"),
                      ("E3", "Seres inconscientes", "Seres sem percepção"),
                      ("E4", "ser inconsciente", "ser sem percepção"),
                      ("E5", "existência inconsciente", "existência sem percepção"),
                      ("E6", "realização inconsciente", "realização sem percepção")]:
        add(rid, f"{a} -> {b} (only where pali has asaññasatt*/asaññabhav*)",
            L + re.escape(a) + R, b, pali_filter=asa_filter)
    return r


def apply_rules(rules, seg, text, work, loc, sample_cap):
    changed = False
    for rule in rules:
        if rule.skip_http and "http" in text:
            continue
        if rule.pali_filter is not None and not rule.pali_filter(seg):
            continue
        spans = _tag_spans(text)
        n = [0]

        def sub(m, rule=rule, spans=spans, n=n, text=text):
            if _in_tag(m.start(), spans):
                return m.group(0)
            out = rule.repl(m) if callable(rule.repl) else m.expand(rule.repl)
            if out is None:
                rule.skipped[work] += 1
                return m.group(0)
            if out != m.group(0):
                n[0] += 1
                if len(rule.samples) < sample_cap:
                    a, b = max(0, m.start() - 45), m.end() + 45
                    rule.samples.append((loc, text[a:b].replace("\n", " "),
                                         (text[a:m.start()] + out + text[m.end():b]).replace("\n", " ")))
            return out

        new = rule.rx.sub(sub, text)
        if n[0]:
            rule.by_work[work] += n[0]
            rule.segs_by_work[work] += 1
            text = new
            changed = True
    return text, changed


# --------------------------------------------------------------------------
# File I/O helpers (byte-exact round trip)
# --------------------------------------------------------------------------
def read_text(path):
    with open(path, encoding="utf-8", newline="") as fh:
        return fh.read()


def write_text(path, text):
    with open(path, "w", encoding="utf-8", newline="") as fh:
        fh.write(text)


CORPUS_FORMATS = ({"indent": 2}, {"separators": (",", ":")})


def corpus_files():
    return sorted(p for p in WORKS_DIR.glob("*/*.json") if p.name != "index.json")


def process_corpus(rules, apply, sample_cap):
    stats = Counter()
    for path in corpus_files():
        raw = read_text(path)
        data = json.loads(raw)
        if not isinstance(data, list):
            continue
        trail = "\n" if raw.endswith("\n") else ""
        # Corpus files come in two serializations: indent=2 (most) and compact (37 files).
        # Detect each file's own format and reproduce it exactly.
        kw = next((k for k in CORPUS_FORMATS if json.dumps(data, ensure_ascii=False, **k) + trail == raw), None)
        if kw is None:
            print(f"ABORT: {path} does not round-trip byte-for-byte", file=sys.stderr)
            sys.exit(2)
        stats["fmt_" + ("indent2" if "indent" in kw else "compact")] += 1
        work = path.parent.name
        file_changed = False
        for seg in data:
            pt = seg.get("pt")
            if not isinstance(pt, str) or not pt:
                continue
            loc = f"{work}/{path.stem} id={seg.get('id')}"
            new, ch = apply_rules(rules, seg, pt, work, loc, sample_cap)
            if ch:
                seg["pt"] = new
                file_changed = True
                stats["segments_changed"] += 1
        stats["files_scanned"] += 1
        if file_changed:
            stats["files_changed"] += 1
            if apply:
                write_text(path, json.dumps(data, ensure_ascii=False, **kw) + trail)
    return stats


# --------------------------------------------------------------------------
# G. pali_core.json (sense pt fields only; PT-PT -> PT-BR spellings)
# --------------------------------------------------------------------------
G_EXCEPT = {"facção", "facções", "Facção", "Facções"}  # valid PT-BR as-is ("acç" is a legit cluster here)
G_SUBS = [("acç", "aç"), ("Acç", "Aç"), ("activ", "ativ"), ("Activ", "Ativ"),
          ("assumpç", "assunç"), ("selecç", "seleç")]
G_TOKEN = re.compile(r"[\wÀ-ÿ]*(?:acç|Acç|activ|Activ|assumpç|selecç)[\wÀ-ÿ]*")
G_ACTUAL = re.compile(L + r"actual" + R)
G_SALUT = re.compile(L + r"salutare" + R)


def g_fix(text, words):
    def tok(m):
        w = m.group(0)
        if w in G_EXCEPT:
            words[("(kept)", w)] += 1
            return w
        n = w
        for a, b in G_SUBS:
            n = n.replace(a, b)
        words[(w, n)] += 1
        return n

    out = G_TOKEN.sub(tok, text)

    def simple(rx, to):
        def f(m):
            words[(m.group(0), to)] += 1
            return to
        return f

    out = G_ACTUAL.sub(simple(G_ACTUAL, "atual"), out)
    out = G_SALUT.sub(simple(G_SALUT, "salutar"), out)
    return out


def process_pali_core(apply, sample_cap):
    path = ROOT / "data" / "dictionary" / "pali_core.json"
    raw = read_text(path)
    data = json.loads(raw)
    ser = lambda d: json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    if ser(data) != raw:
        print(f"ABORT: {path} does not round-trip", file=sys.stderr)
        sys.exit(2)
    words, samples, nsenses = Counter(), [], 0
    for e in data["entries"]:
        for s in e.get("senses", []):
            v = s.get("pt")
            if not isinstance(v, str):
                continue
            new = g_fix(v, Counter())  # per-sense pass first (cheap check)
            if new != v:
                nsenses += 1
                g_fix(v, words)
                s["pt"] = new
                if len(samples) < sample_cap:
                    samples.append((f"pali_core {e['h']} sense {s.get('id')}", v[:110], new[:110]))
    changed = nsenses > 0
    if changed and apply:
        write_text(path, ser(data))
    return nsenses, words, samples


# --------------------------------------------------------------------------
# H. vocabulary.json
# --------------------------------------------------------------------------
H_USAGE = {
    "kilesa": [("impurezas/defilements mentais", "impurezas/contaminações mentais")],
    "pa_iccasamupp_da": [("do Buddhism e do Abhidhamma", "do Budismo e do Abhidhamma")],
    # "dos defilements" -> "das contaminações" so the article agrees with the feminine noun
    "m_n_nusaya": [("análise abhidhâmmica dos defilements", "análise abhidhâmmica das contaminações")],
}


def process_vocabulary(apply):
    path = ROOT / "data" / "srs" / "vocabulary.json"
    raw = read_text(path)
    data = json.loads(raw)
    ser = lambda d: json.dumps(d, ensure_ascii=False, separators=(",", ":"))
    if ser(data) != raw:
        print(f"ABORT: {path} does not round-trip", file=sys.stderr)
        sys.exit(2)
    log = []
    cards = data["cards"]
    dup = [c for c in cards if c["id"] == "pah_na"]
    if len(dup) == 2 and not any(c["id"] == "pah_na_2" for c in cards):
        log.append(f"id pah_na (rank {dup[1]['rank']}, h={dup[1]['h']}) -> pah_na_2; first card "
                   f"(rank {dup[0]['rank']}, h={dup[0]['h']}) keeps pah_na")
        dup[1]["id"] = "pah_na_2"
    for c in cards:
        for old, new in H_USAGE.get(c["id"], []):
            u = c.get("usage", "")
            if old in u:
                log.append(f"{c['id']}.usage: ...{old}... -> ...{new}...")
                c["usage"] = u.replace(old, new)
    if log and apply:
        write_text(path, ser(data))
    return log


# --------------------------------------------------------------------------
# I. abhidhamma_cards.json
# --------------------------------------------------------------------------
I_SUBS = [("Adosa (Não-ódio)", "Adosa (Não-aversão)"), ("Raiz bela de não-ódio", "Raiz bela de não-aversão")]


def process_cards(apply):
    path = ROOT / "data" / "srs" / "abhidhamma_cards.json"
    raw = read_text(path)
    data = json.loads(raw)
    ser = lambda d: json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    if ser(data) != raw:
        print(f"ABORT: {path} does not round-trip", file=sys.stderr)
        sys.exit(2)
    log = []

    def walk(o, p):
        if isinstance(o, dict):
            for k, v in list(o.items()):
                if k == "pt" and isinstance(v, str):
                    new = v
                    for a, b in I_SUBS:
                        new = new.replace(a, b)
                    if new != v:
                        log.append(f"{p}.pt: {v[:90]!r} -> {new[:90]!r}")
                        o[k] = new
                else:
                    walk(v, f"{p}.{k}")
        elif isinstance(o, list):
            for i, v in enumerate(o):
                walk(v, f"{p}[{i}]")

    walk(data["cards"], "cards")
    if log and apply:
        write_text(path, ser(data))
    return log


# --------------------------------------------------------------------------
# J. vocabulary_blocks.md (doctrinal facts verified against
#    docs/09_abhidhamma_knowledge_base_pt.md §6.1: kamma-paccaya is no. 13;
#    and the standard 18-dhātu order: ... mano(16), dhamma(17), manoviññāṇa(18))
# --------------------------------------------------------------------------
J_SUBS = [
    ("12ª entre os 24 paccayas", "13ª entre os 24 paccayas"),
    ("O 18º elemento (*dhātu*) no sistema das 18 dhātus", "O 17º elemento (*dhātu*) no sistema das 18 dhātus"),
    ("bhavanga-citta", "bhavaṅga-citta"),
]


def process_blocks(apply):
    path = ROOT / "data" / "dictionary" / "vocabulary_blocks.md"
    text = read_text(path)
    log = []
    for a, b in J_SUBS:
        n = text.count(a)
        if n:
            log.append(f"{n}x {a!r} -> {b!r}")
            text = text.replace(a, b)
    if log and apply:
        write_text(path, text)
    return log


# --------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--dry-run", action="store_true", help="report only (default)")
    g.add_argument("--apply", action="store_true", help="write the changes")
    ap.add_argument("--samples", type=int, default=5, help="before/after snippets per rule (default 5)")
    args = ap.parse_args()
    apply = args.apply
    print(f"mode: {'APPLY' if apply else 'DRY-RUN'}")

    rules = build_rules()
    st = process_corpus(rules, apply, args.samples)
    print(f"\n== corpus: {st['files_scanned']} files scanned ({st['fmt_indent2']} indent=2, {st['fmt_compact']} compact), {st['files_changed']} files "
          f"{'rewritten' if apply else 'would change'}, {st['segments_changed']} segments changed")
    total = 0
    for rule in rules:
        n = sum(rule.by_work.values())
        total += n
        sk = sum(rule.skipped.values())
        print(f"\n[{rule.id}] {rule.desc}: {n} replacements in {sum(rule.segs_by_work.values())} segments"
              + (f" (guard-skipped {sk})" if sk else ""))
        if n:
            print("    per work: " + ", ".join(f"{w}={c}" for w, c in sorted(rule.by_work.items())))
        for loc, b, a in rule.samples:
            print(f"    - {loc}\n        before: ...{b}...\n        after:  ...{a}...")
    print(f"\ncorpus total replacements: {total}")

    nsenses, words, samples = process_pali_core(apply, args.samples)
    print(f"\n== G pali_core.json: {nsenses} senses {'rewritten' if apply else 'would change'}")
    for (a, b), c in sorted(words.items()):
        print(f"    {a} -> {b}  x{c}")
    for loc, b, a in samples:
        print(f"    - {loc}\n        before: {b}\n        after:  {a}")

    print("\n== H vocabulary.json")
    for line in process_vocabulary(apply):
        print("    " + line)
    print("\n== I abhidhamma_cards.json")
    for line in process_cards(apply):
        print("    " + line)
    print("\n== J vocabulary_blocks.md")
    for line in process_blocks(apply):
        print("    " + line)
    if not apply:
        print("\n(dry-run: nothing written; re-run with --apply)")


if __name__ == "__main__":
    main()
