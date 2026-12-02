#!/usr/bin/env python3
"""Apply the PT "Pali terms are not translated" policy to the corpus ``pt`` field.

Policy (authoritative): in Portuguese text the technical terms
    kilesa, kusala, akusala, citta, manas (mano), cetasika
are NOT translated; the Pali word is written instead (plurals take an -s:
kilesas, cittas, cetasikas; kusala/akusala are invariable).  Four terms are ON
HOLD and never touched here: sahajata, sappatigha, piti, paticcasamuppada.

Scope: ONLY ``pt`` of segments in data/works/<work>/<part>.json.  ``pali``,
``en``, ``es`` and every other key are left alone.

Rules (every rule is gated on the segment's own ``pali`` field):
  R1  kilesa    defilezas/deflicoes/deforcoes/defilecoes/defilamentos/defasamentos/
                defilementos/defuncoes/defasagens/defilements -> kilesa(s) (+ strictly
                gated contaminacoes, impurezas, corrupcoes)
  R2  kusala    beneficos/saluteres/habeis/saudaveis/salubres -> kusala;
                prejudiciais/insalutares/inabeis/insalubres -> akusala
  R3a cetasika  fator(es) mental/mentais, concomitante(s) mental/mentais,
                fatores concomitantes -> cetasika(s)
  R3b citta     mente(s)/consciencia(s) -> citta(s)   (Pali works only)
  R3c manas     mente(s) -> manas where the Pali has mano/manas and no citta
  R4  Level-1   parinirvana -> parinibbana, stray ``\\2`` artefact, capitalised
                Jhanas/Vipassana/Parinibbana diacritics

Gender decisions (measured on the existing corpus, see report): kilesa is
FEMININE ("das kilesas"), citta / cetasika / manas are MASCULINE ("os cittas",
"os cetasikas").  When a replaced word has the other gender, directly preceding
determiners/adjectives are re-inflected and a following adjective is re-inflected
only if it is on the vetted list; any other case is SKIPPED and counted.

Usage:
  python3 scripts/apply_pt_terms_policy.py              # dry-run (default)
  python3 scripts/apply_pt_terms_policy.py --apply      # write the changes
  python3 scripts/apply_pt_terms_policy.py --samples 12 # more before/after snippets
  python3 scripts/apply_pt_terms_policy.py --skips 25   # longer skipped-pattern tables

Design (same as apply_pt_audit_fixes.py, whose helpers are imported): a file is
rewritten only if something changed; its serialization (indent=2 or compact) and
trailing newline are preserved byte-for-byte; text inside HTML tags and any
segment containing a URL is never touched; the script is idempotent (the output
of every rule can no longer match that rule).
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
import apply_pt_audit_fixes as base  # noqa: E402  (reuse of the reviewed I/O + tag helpers)

L, R = base.L, base.R
SL, SR = base.SL, base.SR  # strict boundaries: also reject hyphen / apostrophe neighbours
SEED = 20260101

# Works whose ``pali`` field holds the ENGLISH source (not Pali): citta/manas
# renderings cannot be verified against it, so R3b/R3c leave them alone.
ENGLISH_SOURCE = {
    "abhidhamma-in-daily-life", "buddhism-in-daily-life", "dhamma-now", "dhamma-now-2",
    "introduction-to-the-abhidhamma", "lessons-in-abhidhamma", "path-without-ownership",
    "the-buddhas-path", "the-buddhist-teaching-on-physical-phenomena", "the-conditionality-of-life",
}

# --------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------


def match_case(src, new):
    """Give ``new`` the capitalisation of ``src`` (first letter only)."""
    if src[:1].isupper():
        return new[:1].upper() + new[1:]
    return new


class RS:
    """Per-rule statistics + reservoir-sampled before/after snippets."""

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
    """actions: list of edit-lists (one per replaced word).  Returns the new text."""
    accepted, applied = [], []
    for edits in actions:
        if any(_overlap(e, o) and e != o for e in edits for o in accepted):
            rs.skip["overlap with a neighbouring edit"] += 1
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
# Gender / agreement tables
# --------------------------------------------------------------------------
# Edge determiners (close the left edge of the noun phrase) and other determiners /
# adjectives that may precede the noun.
EDGE_F2M = {
    "a": "o", "as": "os", "da": "do", "das": "dos", "na": "no", "nas": "nos", "à": "ao", "às": "aos",
    "pela": "pelo", "pelas": "pelos", "uma": "um", "umas": "uns", "numa": "num", "numas": "nuns",
    "duma": "dum", "dumas": "duns", "esta": "este", "estas": "estes", "essa": "esse", "essas": "esses",
    "aquela": "aquele", "aquelas": "aqueles", "desta": "deste", "destas": "destes", "dessa": "desse",
    "dessas": "desses", "daquela": "daquele", "daquelas": "daqueles", "nesta": "neste", "nestas": "nestes",
    "nessa": "nesse", "nessas": "nesses", "naquela": "naquele", "naquelas": "naqueles",
    "àquela": "àquele", "àquelas": "àqueles", "cuja": "cujo", "cujas": "cujos",
}
DET_F2M = {
    "sua": "seu", "suas": "seus", "minha": "meu", "minhas": "meus", "nossa": "nosso", "nossas": "nossos",
    "toda": "todo", "todas": "todos", "outra": "outro", "outras": "outros", "alguma": "algum",
    "algumas": "alguns", "nenhuma": "nenhum", "certa": "certo", "certas": "certos", "mesma": "mesmo",
    "mesmas": "mesmos", "própria": "próprio", "próprias": "próprios", "única": "único", "únicas": "únicos",
    "última": "último", "últimas": "últimos", "penúltima": "penúltimo", "primeira": "primeiro",
    "primeiras": "primeiros", "segunda": "segundo", "segundas": "segundos", "terceira": "terceiro",
    "quarta": "quarto", "quinta": "quinto", "sexta": "sexto", "sétima": "sétimo", "oitava": "oitavo",
    "nona": "nono", "décima": "décimo", "duas": "dois", "determinada": "determinado",
    "determinadas": "determinados", "respectiva": "respectivo", "respectivas": "respectivos",
    "várias": "vários", "diversas": "diversos", "muitas": "muitos", "tantas": "tantos", "poucas": "poucos",
    "quantas": "quantos", "ambas": "ambos", "mera": "mero", "meras": "meros", "bela": "belo", "belas": "belos", "pura": "puro",
    "puras": "puros", "boa": "bom", "boas": "bons", "má": "mau", "más": "maus", "nova": "novo",
    "novas": "novos", "antiga": "antigo", "antigas": "antigos", "simples": "simples",
}
EDGE_M2F = {
    "o": "a", "os": "as", "do": "da", "dos": "das", "no": "na", "nos": "nas", "ao": "à", "aos": "às",
    "pelo": "pela", "pelos": "pelas", "um": "uma", "uns": "umas", "num": "numa", "nuns": "numas",
    "dum": "duma", "duns": "dumas", "este": "esta", "estes": "estas", "esse": "essa", "esses": "essas",
    "aquele": "aquela", "aqueles": "aquelas", "deste": "desta", "destes": "destas", "desse": "dessa",
    "desses": "dessas", "daquele": "daquela", "daqueles": "daquelas", "neste": "nesta", "nestes": "nestas",
    "nesse": "nessa", "nesses": "nessas", "naquele": "naquela", "naqueles": "naquelas", "cujo": "cuja",
    "cujos": "cujas",
}
DET_M2F = {
    "seu": "sua", "seus": "suas", "meu": "minha", "meus": "minhas", "nosso": "nossa", "nossos": "nossas",
    "todo": "toda", "todos": "todas", "outro": "outra", "outros": "outras", "algum": "alguma",
    "alguns": "algumas", "nenhum": "nenhuma", "certo": "certa", "certos": "certas", "mesmo": "mesma",
    "mesmos": "mesmas", "próprio": "própria", "próprios": "próprias", "único": "única", "únicos": "únicas",
    "último": "última", "últimos": "últimas", "primeiro": "primeira", "primeiros": "primeiras",
    "segundo": "segunda", "segundos": "segundas", "terceiro": "terceira", "vários": "várias",
    "diversos": "diversas", "muitos": "muitas", "tantos": "tantas", "poucos": "poucas", "ambos": "ambas",
    "dois": "duas",
}
F2M = {**EDGE_F2M, **DET_F2M}
M2F = {**EDGE_M2F, **DET_M2F}

# Feminine adjectives that may FOLLOW the noun and have a vetted masculine form.
ADJ_F2M_EXPLICIT = {
    "vista": "visto", "feita": "feito", "descrita": "descrito", "proposta": "proposto", "encoberta": "encoberto",
    "imediata": "imediato", "fraca": "fraco", "lenta": "lento", "exausta": "exausto", "insatisfeita": "insatisfeito",
    "sujeita": "sujeito", "apta": "apto", "serena": "sereno", "neutra": "neutro", "astuta": "astuto",
    "tolas": "tolos", "distintas": "distintos", "puras": "puros", "supremas": "supremos", "excelsas": "excelsos",
    "liberta": "liberto", "tua": "teu", "supremas": "supremos", "mesmíssima": "mesmíssimo",
    "belas": "belos", "dispersa": "disperso", "dita": "dito", "ditas": "ditos", "alheias": "alheios",
    "alheia": "alheio", "pura": "puro", "bela": "belo", "futura": "futuro", "dura": "duro", "vaga": "vago",
    "cega": "cego", "reta": "reto", "excelsa": "excelso", "assassina": "assassino", "tola": "tolo",
    "clara": "claro", "propícia": "propício", "diversa": "diverso", "distinta": "distinto",
    "interna": "interno", "externa": "externo", "nova": "novo", "antiga": "antigo", "boa": "bom", "má": "mau",
    "passada": "passado", "maleável": "maleável", "calma": "calmo", "quieta": "quieto", "plena": None,
    "pacífica": "pacífico", "benéfica": "benéfico", "meritória": "meritório", "mundana": "mundano",
    "supramundana": "supramundano", "humilde": "humilde", "limitada": "limitado", "pura": "puro",
}
ADJ_REGEX = [  # (feminine suffix, masculine suffix)
    ("adas", "ados"), ("ada", "ado"), ("idas", "idos"), ("ida", "ido"), ("ídas", "ídos"), ("ída", "ído"), ("osas", "osos"), ("osa", "oso"),
    ("ivas", "ivos"), ("iva", "ivo"), ("órias", "órios"), ("ória", "ório"), ("oras", "ores"),
    ("ora", "or"), ("icas", "icos"), ("ica", "ico"), ("anas", "anos"), ("ana", "ano"),
    ("eiras", "eiros"), ("eira", "eiro"), ("ínas", "ínos"), ("ensas", "ensos"),
]
# Words ending in -a/-as that are NOT feminine adjectives (follower context).
CLOSED_A = {
    "a", "as", "da", "das", "na", "nas", "pela", "pelas", "para", "essa", "esta", "dessa", "desta", "daquela",
    "naquela", "nessa", "nesta", "uma", "umas", "cada", "dela", "delas", "nela", "nelas", "ela", "elas",
    "cessa", "torna", "surgirá", "cessará", "ocorrerá", "atua", "funciona", "muda", "toma", "alcança",
    "corre", "fica", "examina", "transita", "costuma", "realiza", "depende", "aumenta", "vacila", "gera",
    "treme", "continua", "persiste", "prossegue", "perca", "tenha", "esteja", "seja", "vá", "ora", "agora",
    "contra", "outra", "sua", "toda", "pra", "mas", "etc", "pe", "como", "era", "seria", "foi", "tinha",
    "estava", "havia", "podia", "deixa", "sofre", "conhece", "sabe", "percebe", "pensa", "chama", "segue",
    "inclui", "tem", "obtém", "faz", "traz", "leva", "vê", "dá", "usa", "ajuda", "causa", "indica",
    "significa", "existe", "pode", "deve", "precisa", "começa", "termina", "acaba", "passa", "produz",
    "busca", "opera", "exista", "deseja", "esgota", "entra", "salta", "origina", "derrama", "recua", "observa",
    "sonha", "articula", "perambula", "sustenta", "conduza", "ocorra", "fora", "acima", "cobiça", "cujas", "atinja",
    "benfazeja", "desperta", "nunca", "experimenta", "prossiga", "surja", "aquela", "aquelas", "apenas", "ainda", "trinta", "quarenta",
    "cinquenta", "sessenta", "setenta", "oitenta", "noventa", "meia", "tanta", "quanta", "cada",
    "recebe", "possui", "mantém", "ocorre", "surge", "cria", "desenvolve", "adquire", "toca", "move",
}
SUSPECT_PREV_ALLOWED = CLOSED_A | {"para", "cada", "ora", "agora", "contra"}
VERB_A = re.compile(r"^[^\W\d_]+(?:ava|avam|ia|iam)$")  # imperfect verbs ("surgia", "cessava")
PALI_CLUSTER = re.compile(r"[āīūṃṅñṇṭḍḷṛṣśḥ]|kk|tt|pp|cc|jj|dd|kh|gh|jh|dh|bh|th|ph")
PALI_WORDS = {"kusala", "akusala", "citta", "cittas", "sobhana", "asobhana", "javana", "kiriya", "vipaka",
              "manas", "mano", "kamma", "dhamma", "kilesa", "cetasika", "cetasikas", "asankhara",
              "sasankhara", "ahetuka", "sahetuka", "tadarammana", "bhavanga", "nama", "rupa"}
COPULA = {"é", "são", "está", "estão", "seja", "sejam", "esteja", "estejam", "foi", "foram", "será", "serão",
          "fica", "ficam", "era", "eram", "estava", "estavam", "torna-se"}
ADV = {"não", "também", "sempre", "apenas", "ainda", "já", "muito", "mais", "só", "somente", "totalmente",
       "completamente", "sempre", "então"}

PREV_TOK = re.compile(r"([^\W_]+)(\s+)$")
NEXT_TOK = re.compile(r"(\s+)([^\W_]+)")


def prev_token(text, pos):
    m = PREV_TOK.search(text[max(0, pos - 40):pos])
    if not m:
        return None
    off = max(0, pos - 40)
    return m.start(1) + off, m.end(1) + off, m.group(1)


def next_token(text, pos):
    m = NEXT_TOK.match(text, pos)
    if not m:
        return None
    return m.start(2), m.end(2), m.group(2)


def is_paliish(w):
    lw = w.lower()
    return lw in PALI_WORDS or bool(PALI_CLUSTER.search(lw))


def suspect_fem(w):
    """Unknown word ending in -a/-as that could be a feminine adjective."""
    lw = w.lower()
    if not (lw.endswith("a") or lw.endswith("as")):
        return False
    if lw in CLOSED_A or is_paliish(lw) or any(ch.isdigit() for ch in lw) or VERB_A.match(lw):
        return False
    return True


def adj_f2m(lw):
    if lw in ADJ_F2M_EXPLICIT:
        return ADJ_F2M_EXPLICIT[lw]
    for f, m in ADJ_REGEX:
        if lw.endswith(f) and len(lw) > len(f) + 1:
            return lw[: -len(f)] + m
    return None


NUMS = {"dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
        "quatorze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove", "vinte", "trinta",
        "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa", "cem", "mil", "e",
        "grandes", "diferentes", "demais", "restantes", "mesmos"}
AUX = COPULA | ADV | {"deve", "devem", "pode", "podem", "ser", "estar", "sido", "tenha", "tenham", "têm", "tem",
                      "que", "não"}
INV_PALI = {"kusala", "akusala", "sobhana", "asobhana"}
PP_EDGES = {"da", "das", "na", "nas", "pela", "pelas", "à", "às", "desta", "destas", "dessa", "dessas", "daquela",
            "daquelas", "nesta", "nestas", "nessa", "nessas", "naquela", "naquelas", "àquela", "àquelas", "numa",
            "numas", "duma", "dumas"}
PREPS = {"de", "com", "sem", "por", "para", "em", "entre", "sobre", "sob", "até", "desde", "após", "perante",
         "contra", "durante", "segundo", "através", "ante", "como", "mediante", "pelo", "pelos"}
GOVERN_A = {"devido", "relação", "respeito", "graças", "referente", "referentes", "semelhante", "comparação",
            "junto", "perante", "associada", "associado", "sujeito", "sujeita", "ligada", "ligado"}


def agree_f2m(text, start, end, rs):
    """Re-inflect the surroundings of a FEMININE noun that becomes MASCULINE.

    Returns (edits, None) or (None, reason).  ``start``/``end`` delimit the noun.
    """
    edits = []
    # ---- preceding determiners / adjectives ---------------------------------
    pos, first, edge = start, True, None
    while True:
        pt = prev_token(text, pos)
        if pt is None:
            break
        s, e, tok = pt
        low = tok.lower()
        if low in F2M:
            if low in EDGE_F2M:
                edge = low
            if low == "a":
                # prepositional "a" ("devido a mente") is not an article: look at the token before it
                pp = prev_token(text, s)
                if pp and pp[2].lower() in GOVERN_A:
                    return None, "prev: preposition 'a' after " + pp[2].lower()
            edits.append((s, e, match_case(tok, F2M[low])))
            pos, first = s, False
            continue
        if low in ("plena", "pleno"):
            return None, "prev: plena (sati)"
        if low in NUMS and not (low == "e" and first):
            pos, first = s, False  # numerals / invariable quantifiers: look through them
            continue
        cv = adj_f2m(low) if (low not in CLOSED_A and edge is None) else None
        if cv is not None:  # prenominal feminine adjective ("a referida mente")
            edits.append((s, e, match_case(tok, cv)))
            pos, first = s, False
            continue
        if first and edge is None and suspect_fem(tok):
            return None, "prev: " + low
        # "Quantas são as mentes" -> "Quantos são os cittas"
        if low in COPULA:
            pp = prev_token(text, s)
            if pp and pp[2].lower() == "quantas":
                edits.append((pp[0], pp[1], match_case(pp[2], "quantos")))
        break
    # ---- is the NP a clause subject?  (predicative adjectives only agree with a subject) ----
    lead = prev_token(text, pos)
    in_pp = (edge in PP_EDGES) or (lead is not None and lead[2].lower() in PREPS)
    # ---- following adjectives (direct, coordinated, or predicative after an auxiliary) ----
    pos, chain, steps = end, 0, 0
    while steps < 8:
        steps += 1
        nt = next_token(text, pos)
        if nt is None:
            break
        s, e, tok = nt
        low = tok.lower()
        if low in AUX:
            if in_pp and chain == 0:
                break  # "na porta da mente deve ser entendida": the adjective belongs to another subject
            pos = e
            continue
        if low in ("e", "ou") and chain > 0:
            pos = e
            continue
        if low in INV_PALI:  # "citta kusala ou indeterminada": invariable adjective, keep scanning
            pos, chain = e, chain + 1
            continue
        if low in CLOSED_A or is_paliish(low):
            break
        conv = adj_f2m(low)
        if conv is not None:
            if conv != low:
                edits.append((s, e, match_case(tok, conv)))
            pos, chain = e, chain + 1
            continue
        if suspect_fem(tok):
            return None, "follow: " + low
        break
    return edits, None


def agree_m2f(text, start, end, rs):
    """Re-inflect the surroundings of a MASCULINE noun that becomes FEMININE (R1 only)."""
    edits = []
    pos = start
    while True:
        pt = prev_token(text, pos)
        if pt is None:
            break
        s, e, tok = pt
        low = tok.lower()
        if low in M2F:
            if low == "a":
                return None, "prev: a"
            edits.append((s, e, match_case(tok, M2F[low])))
            pos = s
            continue
        if low in NUMS and low != "e":
            pos = s
            continue
        break
    pos, steps = end, 0
    while steps < 8:
        steps += 1
        nt = next_token(text, pos)
        if nt is None:
            break
        low = nt[2].lower()
        if low in AUX or low in ("terem", "ter", "sido"):
            pos = nt[1]
            continue
        if re.search(r"(?:ad|id|ído|os|iv|ic|an)(?:o|os)$", low) and low not in M2F and low not in ("como", "algo"):
            return None, "follow: masculine adjective " + low
        break
    return edits, None


# --------------------------------------------------------------------------
# Glosses "kilesa (contaminações)" / "benéfico (kusala)" -- avoid doubled terms
# --------------------------------------------------------------------------
def gloss_after(text, end, pali, stem_re, kw):
    """Handle a parenthetical gloss right after the replaced word.

    Returns (extra_edit | None, skip_reason | None).
    """
    m = re.match(r"(\s*)\(\s*(?:<i>)?([^\W\d_]+)(?:</i>)?\s*\)", text[end:])
    if not m:
        return None, None
    inner = m.group(2)
    low = inner.lower()
    if stem_re.match(low):
        return (end, end + m.end(), ""), None  # "(kilesa)" duplicates the new word -> drop it
    if kw not in low and low in pali.lower() and is_paliish(low):
        return None, "gloss (" + low + ")"  # another Pali term: the candidate renders that term instead
    return None, None


def gloss_before(text, start, end, term_re):
    """"kilesa (contaminações)": the candidate is a translation gloss of the Pali term -> drop it."""
    m = re.search(r"(" + term_re + r")(\s+)\(\s*(?:(?:as|os|a|o|das|dos)\s+)?$", text[max(0, start - 60):start], re.I)
    if not m or not text.startswith(")", end):
        return None
    off = max(0, start - 60)
    return (off + m.end(1), end + 1, "")


# --------------------------------------------------------------------------
# Rule: R4 (Level-1 items)
# --------------------------------------------------------------------------
PARINIRVANA = re.compile(L + r"([Pp])arinirvana(s?)" + R)
PARINIB_CAP = re.compile(L + r"Parinibbana(s?)" + R)
JHANA_CAP = re.compile(L + r"Jhana(s?)" + R)
VIPASS_CAP = re.compile(L + r"Vipassana" + R)
ARTEFACT = re.compile(r"(?<=[^\W\d_])\\2(?=\W|s\b)")


def r4(seg, text, work, loc, rules, rng, cap):
    pali = (seg.get("pali") or "").lower()
    spans = base._tag_spans(text)
    http = "http" in text
    for rid, rx, fn, gate in (
        ("R4a", PARINIRVANA, lambda m: m.group(1) + "arinibbāna" + m.group(2), "parinibbā" in pali),
        ("R4b", ARTEFACT, lambda m: "", True),
        ("R4c", PARINIB_CAP, lambda m: "Parinibbāna" + m.group(1), True),
        ("R4d", JHANA_CAP, lambda m: "Jhāna" + m.group(1), True),
        ("R4e", VIPASS_CAP, lambda m: "Vipassanā", True),
    ):
        rs = rules[rid]
        if rid != "R4b" and http:
            continue
        acts = []
        for m in rx.finditer(text):
            if base._in_tag(m.start(), spans):
                continue
            if not gate:
                rs.skip["pali lacks parinibbā"] += 1
                continue
            acts.append([(m.start(), m.end(), fn(m))])
        if acts:
            text = commit(rs, work, loc, text, acts, rng, cap)
            spans = base._tag_spans(text)
    return text


# --------------------------------------------------------------------------
# Rule: R1 kilesa
# --------------------------------------------------------------------------
KIL_FEM = r"defilezas?|deflições|deflição|deforções|deforção|defileções|defileção|defunções|defunção|defasagens|defasagem"
KIL_MASC = r"defilamentos?|defasamentos?|defilementos?"
KIL_EN = r"defilements"
KIL_RX = re.compile(SL + r"(" + KIL_FEM + r"|" + KIL_MASC + r"|" + KIL_EN + r")" + SR, re.I)
KIL_STEM = re.compile(r"(?:kilesa|kilesā|kilesas|kilese|kilesānaṃ)$")
KIL_TERM = r"kilesas?|kilesā"
SRC_KIL = re.compile(r"kiles|defilement", re.I)
NAO_SL = r"(?:(?<![\w'’\-])|(?<=[Nn]ão-))"  # also accepts "não-impureza" (a-kilesa)
CONTAM_RX = re.compile(NAO_SL + r"(contaminações?)" + SR, re.I)
IMPUR_RX = re.compile(NAO_SL + r"(impurezas?)" + SR, re.I)
CORRUP_RX = re.compile(SL + r"(corrupç(?:ão|ões))" + SR, re.I)


def kilesa_form(word):
    return match_case(word, "kilesas" if word.lower().endswith("s") else "kilesa")


def r1(seg, text, work, loc, rules, rng, cap):
    pali = (seg.get("pali") or "")
    gate = bool(SRC_KIL.search(pali))
    n_src = len(SRC_KIL.findall(pali))
    spans = base._tag_spans(text)
    if "http" in text:
        return text
    english = work in ENGLISH_SOURCE
    # ---- R1a: the corrupted "defilamentos" family -------------------------------
    rs = rules["R1a"]
    acts = []
    for m in KIL_RX.finditer(text):
        if base._in_tag(m.start(), spans):
            continue
        word = m.group(1)
        if not gate:
            rs.skip["pali has no 'kiles'"] += 1
            continue
        masc = re.fullmatch(KIL_MASC, word, re.I) is not None
        edits = []
        if masc:
            ed, why = agree_m2f(text, m.start(), m.end(), rs)
            if ed is None:
                rs.skip["agreement (masc->fem): " + why.split(":")[0]] += 1
                rs.skip_w[(word.lower(), why)] += 1
                continue
            edits.extend(ed)
        extra, why = gloss_after(text, m.end(), pali, KIL_STEM, "kiles")
        if why:
            rs.skip["gloss"] += 1
            rs.skip_w[(word.lower(), why)] += 1
            continue
        if extra:
            edits.append(extra)
        edits.append((m.start(), m.end(), kilesa_form(word)))
        acts.append(edits)
    text = commit(rs, work, loc, text, acts, rng, cap)
    spans = base._tag_spans(text)

    def simple_rule(rid, rx, extra_gate, reason):
        nonlocal text, spans
        rs = rules[rid]
        cands = [m for m in rx.finditer(text) if not base._in_tag(m.start(), spans)]
        if not cands:
            return
        if extra_gate is not None:
            why = extra_gate(cands)
            if why:
                rs.skip[why] += len(cands)
                return
        acts = []
        for m in cands:
            gl = gloss_before(text, m.start(), m.end(), KIL_TERM)
            if gl is not None:
                acts.append([gl])
                rs.extra["gloss dropped (kilesa (X) -> kilesa)"] += 1
                continue
            extra, why = gloss_after(text, m.end(), pali, KIL_STEM, "kiles")
            if why:
                rs.skip["gloss"] += 1
                continue
            edits = [(m.start(), m.end(), kilesa_form(m.group(1)))]
            if extra:
                edits.append(extra)
            acts.append(edits)
        text = commit(rs, work, loc, text, acts, rng, cap)
        spans = base._tag_spans(text)

    # ---- R1b: contaminações -> kilesas (source says kilesa / "defilements") -------
    def gate_contam(cands):
        if not gate:
            return "source has no kilesa/defilement"
        if len(cands) > n_src:
            return "more candidates than kilesa/defilement stems in source"
        return None

    simple_rule("R1b", CONTAM_RX, gate_contam, "")

    # ---- R1c: impurezas -> kilesas only in unambiguous Pali segments ---------------
    def gate_impur(cands):
        if english:
            return "english-source work"
        if not gate:
            return "pali has no 'kiles'"
        if re.search(r"āsav|asubh|asuci|mala|malin|kālus|kāluss|jalla|vimal|nīvaraṇ|sāsav", pali.lower()):
            return "pali has asava/asubha/mala-type word"
        if len(cands) > len(re.findall("kiles", pali.lower())):
            return "more candidates than 'kiles' stems"
        if re.search(r"defil|kilesa|contamina", text, re.I):
            return "segment already renders kilesa another way"
        return None

    simple_rule("R1c", IMPUR_RX, gate_impur, "")

    # ---- R1d: corrupção -> kilesa only where the Pali has plain kilesa, no saṃkilesa --
    def gate_corr(cands):
        pl = pali.lower()
        if english:
            return "english-source work"
        if not gate:
            return "pali has no 'kiles'"
        if re.search(r"saṃkiles|saṅkiles|saṃkilis|saṅkilis|upakkiles|kilesika|sankiles", pl):
            return "pali has saṃkilesa/upakkilesa (different term)"
        if len(cands) > len(re.findall("kiles", pl)):
            return "more candidates than 'kiles' stems"
        return None

    simple_rule("R1d", CORRUP_RX, gate_corr, "")
    return text


# --------------------------------------------------------------------------
# Rule: R2 kusala / akusala
# --------------------------------------------------------------------------
POS_W = r"benéfic(?:o|a|os|as)|salutar(?:es)?|hábil|hábeis|saudáve(?:l|is)|salubres?"
NEG_W = r"prejudiciais|prejudicial|insalutar(?:es)?|inábil|inábeis|inabilidos(?:o|a|os|as)|insalubres?"
R2_RX = re.compile(r"(?<![\w-])(?:(?P<nao>não)(?P<sep>[ -]))?(?:(?P<pos>" + POS_W + r")|(?P<neg>" + NEG_W + r"))(?![\w-])",
                   re.I)
# a hyphen-glued prefix such as "super-benéfico" must not match: guard by the lookbehind above
HITA = re.compile(r"(?<![\wāīūṃṅñṇṭḍḷ])a?hit|hitānukamp|hitesi|hitāya|ahita|atthahita")
KUS_STEM = re.compile(r"a?kusal(?:a|aṃ|ā|o|e|ena|assa|ānaṃ|ānī)?$")
HABIL_FOLLOW = {"em", "na", "no", "nas", "nos", "para", "ao", "aos", "à", "às", "a", "com"}


def classify_kusal(p):
    """Count the kusal stems of the Pali, classified by polarity."""
    pos = neg = nak = naneg = amb = 0
    for m in re.finditer("kusal", p):
        i = m.start()
        w0 = i
        while w0 > 0 and (p[w0 - 1].isalpha()):
            w0 -= 1
        prefix = p[w0:i]
        if prefix == "":
            pos += 1
        elif prefix == "a":
            neg += 1
        elif prefix == "na":
            nak += 1
        elif prefix == "naa":
            naneg += 1
        elif prefix.endswith("kusalā") or prefix.endswith("kusalaā"):
            neg += 1  # kusalākusala = kusala + akusala (sandhi)
        elif prefix.endswith("a") and not prefix.endswith("ā"):
            amb += 1  # compound member ending in -a: cannot tell kusala from akusala
        else:
            pos += 1
    return pos, neg, nak, naneg, amb


def r2(seg, text, work, loc, rules, rng, cap):
    if "http" in text:
        return text
    pali = (seg.get("pali") or "").lower()
    cands = [m for m in R2_RX.finditer(text)]
    if not cands:
        return text
    spans = base._tag_spans(text)
    cands = [m for m in cands if not base._in_tag(m.start(), spans)]
    if not cands:
        return text
    rs = rules["R2"]
    n = len(cands)
    stems = len(re.findall("kusal", pali))
    if stems == 0:
        rs.skip["pali has no kusal"] += n
        return text
    if HITA.search(pali):
        rs.skip["pali has hita-type word"] += n
        return text
    if n > stems:
        rs.skip["more candidates than kusal stems"] += n
        return text
    pos, neg, nak, naneg, amb = classify_kusal(pali)
    acts = []
    for m in cands:
        word = m.group(0)
        is_neg_word = m.group("neg") is not None
        nao = m.group("nao") is not None
        stem_word = m.group("neg") or m.group("pos")
        # ---- decide the replacement ------------------------------------------------
        if not nao and not is_neg_word:  # plain positive word -> kusala
            if pos == 0:
                rs.skip["positive word but pali has no (non-negated) kusal"] += 1
                continue
            repl = "kusala"
        elif not nao and is_neg_word:  # plain negative word -> akusala
            if neg == 0:
                rs.skip["negative word but pali has no akusal"] += 1
                continue
            repl = "akusala"
        elif nao and not is_neg_word:  # não-benéfico
            if neg and not nak:
                repl = "akusala"
            elif nak and not neg:
                repl = m.group("nao") + m.group("sep") + "kusala"  # na-kusala = "não-kusala"
                rs.extra["não-X kept as 'não-kusala' (pali has na-kusala only)"] += 1
            else:
                rs.skip["não-benéfico: akusala vs na-kusala ambiguous in pali"] += 1
                continue
        else:  # não-prejudicial
            if naneg and not neg:
                repl = m.group("nao") + m.group("sep") + "akusala"
            else:
                rs.skip["não-prejudicial: ambiguous in pali"] += 1
                continue
        # ---- local guards ------------------------------------------------------------
        nt = next_token(text, m.end())
        low_w = stem_word.lower()
        if not is_neg_word and nt:
            fl = nt[2].lower()
            if fl == "para" or (low_w.startswith("hábe") or low_w.startswith("háb")) and fl in HABIL_FOLLOW:
                rs.skip["guard: 'benéfico para' / 'hábil em' (beneficial-to / skilled-in)"] += 1
                continue
        extra, why = gloss_after(text, m.end(), pali, KUS_STEM, "kusal")
        if why:
            rs.skip["gloss"] += 1
            rs.skip_w[(word.lower(), why)] += 1
            continue
        edits = [(m.start(), m.end(), match_case(word, repl))]
        if extra:
            edits.append(extra)
        gl = gloss_before(text, m.start(), m.end(), r"a?kusalas?")
        if gl is not None:
            edits = [gl]
            rs.extra["gloss dropped (kusala (X) -> kusala)"] += 1
        acts.append(edits)
    return commit(rs, work, loc, text, acts, rng, cap)


# --------------------------------------------------------------------------
# Rule: R3a cetasika
# --------------------------------------------------------------------------
CET_RX = re.compile(SL + r"(fatores?|concomitantes?)(\s+)(mentais|mental|concomitantes?)" + SR, re.I)
CET_STEM = re.compile(r"cetasik(?:a|ā|as|ānaṃ|e)$")


def r3a(seg, text, work, loc, rules, rng, cap):
    if "http" in text:
        return text
    pali = (seg.get("pali") or "").lower()
    spans = base._tag_spans(text)
    cands = [m for m in CET_RX.finditer(text) if not base._in_tag(m.start(), spans)]
    if not cands:
        return text
    rs = rules["R3a"]
    if "cetasik" not in pali:
        rs.skip["pali has no cetasik"] += len(cands)
        return text
    acts = []
    for m in cands:
        plural = m.group(1).lower().endswith("s") or m.group(3).lower() in ("mentais", "concomitantes")
        edits = []
        pt = prev_token(text, m.start())
        if pt and pt[2].lower() in F2M and pt[2].lower() not in ("a", "à") and pt[2].lower() in EDGE_F2M:
            # the PT treated the word as feminine ("as concomitantes mentais"): normalise to masculine
            ed, why = agree_f2m(text, m.start(), m.end(), rs)
            if ed is None:
                rs.skip["agreement: " + why.split(":")[0]] += 1
                continue
            edits.extend(ed)
        extra, why = gloss_after(text, m.end(), pali, CET_STEM, "cetasik")
        if why:
            rs.skip["gloss"] += 1
            rs.skip_w[(m.group(0).lower(), why)] += 1
            continue
        if extra:
            edits.append(extra)
        edits.append((m.start(), m.end(), match_case(m.group(1), "cetasikas" if plural else "cetasika")))
        acts.append(edits)
    return commit(rs, work, loc, text, acts, rng, cap)


# --------------------------------------------------------------------------
# Rule: R3b citta / R3c manas  (mente / consciência)
# --------------------------------------------------------------------------
MENTE_RX = re.compile(SL + r"(mentes?|consciências?)" + SR, re.I)
CITT_STEM = re.compile(r"citt(?:a|aṃ|ā|āni|as|assa|ena|e|esu|ānaṃ|ato)$")
MANAS_STEM = re.compile(r"(?:mano|manas|manaṃ)$")
MANO_WORD = re.compile(r"(?<![\wāīūṃ])(?:mano|manas(?!ik)|manind)")
VINN = re.compile(r"viññāṇ|vijān")


def r3bc(seg, text, work, loc, rules, rng, cap):
    if "http" in text:
        return text
    spans = base._tag_spans(text)
    cands = [m for m in MENTE_RX.finditer(text) if not base._in_tag(m.start(), spans)]
    if not cands:
        return text
    pali = (seg.get("pali") or "").lower()
    n = len(cands)
    rs_b, rs_c = rules["R3b"], rules["R3c"]
    if work in ENGLISH_SOURCE:
        rs_b.skip["english-source work (pali field is English)"] += n
        return text
    has_citt, has_mano, has_vinn = "citt" in pali, bool(MANO_WORD.search(pali)), bool(VINN.search(pali))
    if has_citt and has_mano:
        rs_b.skip["pali has both citta and mano"] += n
        return text
    if has_vinn:
        rs_b.skip["pali has viññāṇa/vijānana"] += n
        return text
    if has_citt:
        rs, target, stems, stem_re, term = rs_b, "citta", len(re.findall("citt", pali)), CITT_STEM, r"cittas?"
        cs = list(cands)
    elif has_mano:
        rs, target, stems, stem_re, term = rs_c, "manas", len(MANO_WORD.findall(pali)), MANAS_STEM, r"manas"
        cs = [m for m in cands if m.group(1).lower().startswith("mente")]
        if not cs:
            return text
    else:
        rs_b.skip["pali has neither citt nor mano"] += n
        return text
    if target == "manas" and len(cs) > stems:  # (citta: no count gate, samples show the PT repeats the word)
        rs.skip["more candidates than stems in pali"] += len(cs)
        return text
    acts = []
    for m in cs:
        word = m.group(1)
        lw = word.lower()
        plural = lw.endswith("s")
        pt = prev_token(text, m.start())
        nt = next_token(text, m.end())
        # ---- translation gloss of the Pali term: "citta (a mente)" -> "citta" -------------
        gl = gloss_before(text, m.start(), m.end(), term)
        if gl is not None:
            acts.append([gl])
            rs.extra["gloss dropped (term (X) -> term)"] += 1
            continue
        # ---- idioms / other renderings -------------------------------------------------
        if pt and pt[2].lower() == "em":
            rs.skip["idiom 'em mente'"] += 1
            continue
        if pt and pt[2].lower() in ("plena", "pleno"):
            rs.skip["'plena consciência/mente' (sati)"] += 1
            continue
        if nt and nt[2].lower() in ("plena", "pleno"):
            rs.skip["'consciência plena' (sati)"] += 1
            continue
        if (pt and pt[2].lower() in ("citta", "cittas", "manas")) or \
                (nt and nt[2].lower() in ("citta", "cittas", "manas")):
            rs.skip["adjacent to the Pali term already"] += 1
            continue
        gm = re.match(r"\s*\(\s*(?:<i>)?([^\W\d_]+)", text[m.end():])
        kw = "citt" if target == "citta" else "man"
        if gm and kw not in gm.group(1).lower() and gm.group(1).lower() in pali and is_paliish(gm.group(1)):
            rs.skip["gloss with another Pali word"] += 1
            continue
        # ---- agreement ---------------------------------------------------------------------
        ed, why = agree_f2m(text, m.start(), m.end(), rs)
        if ed is None:
            rs.skip["agreement: " + why.split(":")[0]] += 1
            rs.skip_w[(why, "")] += 1
            continue
        edits = list(ed)
        extra, _w = gloss_after(text, m.end(), pali, stem_re, "citt" if target == "citta" else "man")
        if extra:
            edits.append(extra)
        edits.append((m.start(), m.end(), match_case(word, target + ("s" if plural else ""))))
        acts.append(edits)
    return commit(rs, work, loc, text, acts, rng, cap)


# --------------------------------------------------------------------------
# Driver
# --------------------------------------------------------------------------
RULE_DESC = {
    "R1a": "kilesa: defilezas/deflições/deforções/defileções/defunções/defasagens (fem) and defilamentos/"
           "defasamentos/defilementos (masc->fem agreement) + defilements -> kilesa(s)",
    "R1b": "kilesa: contaminações -> kilesas (source has kilesa/defilement, count-gated)",
    "R1c": "kilesa: impurezas -> kilesas (Pali segments, strict gates)",
    "R1d": "kilesa: corrupção/corrupções -> kilesa(s) (Pali has plain kilesa, no saṃkilesa)",
    "R2": "kusala/akusala: benéfico/salutar/hábil/saudável/salubre -> kusala; prejudicial/insalutar/inábil/... -> akusala",
    "R3a": "cetasika: fator(es)/concomitante(s) mental/mentais/concomitantes -> cetasika(s)",
    "R3b": "citta: mente(s)/consciência(s) -> citta(s) (Pali works; pali has citt, no mano/viññāṇa)",
    "R3c": "manas: mente(s) -> manas (pali has mano/manas, no citt)",
    "R4a": "parinirvana/Parinirvana(s) -> parinibbāna (pali has parinibbā)",
    "R4b": "stray '\\2' artefact after a word (Dhamma\\2, sutta\\2s) removed",
    "R4c": "Parinibbana -> Parinibbāna",
    "R4d": "Jhana(s) -> Jhāna(s)",
    "R4e": "Vipassana -> Vipassanā",
}


def process(apply, cap, rng):
    rules = {rid: RS(rid, d) for rid, d in RULE_DESC.items()}
    stats = Counter()
    for path in base.corpus_files():
        raw = base.read_text(path)
        data = json.loads(raw)
        if not isinstance(data, list):
            continue
        trail = "\n" if raw.endswith("\n") else ""
        kw = next((k for k in base.CORPUS_FORMATS if json.dumps(data, ensure_ascii=False, **k) + trail == raw), None)
        if kw is None:
            print(f"ABORT: {path} does not round-trip byte-for-byte", file=sys.stderr)
            sys.exit(2)
        work = path.parent.name
        changed = False
        for seg in data:
            pt = seg.get("pt")
            if not isinstance(pt, str) or not pt:
                continue
            loc = f"{work}/{path.stem} id={seg.get('id')}"
            new = pt
            for fn in (r4, r1, r2, r3a, r3bc):
                new = fn(seg, new, work, loc, rules, rng, cap)
            if new != pt:
                seg["pt"] = new
                changed = True
                stats["segments_changed"] += 1
        stats["files_scanned"] += 1
        if changed:
            stats["files_changed"] += 1
            if apply:
                base.write_text(path, json.dumps(data, ensure_ascii=False, **kw) + trail)
    return rules, stats


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--dry-run", action="store_true", help="report only (default)")
    g.add_argument("--apply", action="store_true", help="write the changes")
    ap.add_argument("--samples", type=int, default=8, help="before/after snippets per rule (default 8)")
    ap.add_argument("--skips", type=int, default=12, help="rows in the skipped-pattern tables (default 12)")
    args = ap.parse_args()
    print(f"mode: {'APPLY' if args.apply else 'DRY-RUN'}")
    rng = random.Random(SEED)
    rules, st = process(args.apply, args.samples, rng)
    print(f"\n== corpus: {st['files_scanned']} files scanned, {st['files_changed']} files "
          f"{'rewritten' if args.apply else 'would change'}, {st['segments_changed']} segments changed")
    total = 0
    for rs in rules.values():
        n = sum(rs.by_work.values())
        total += n
        print(f"\n[{rs.id}] {rs.desc}\n    applied: {n} replacements in {sum(rs.segs.values())} segments; "
              f"skipped: {sum(rs.skip.values())}")
        if n:
            print("    per work: " + ", ".join(f"{w}={c}" for w, c in sorted(rs.by_work.items())))
        for k, v in rs.extra.items():
            print(f"    note: {k} x{v}")
        for k, v in rs.skip.most_common(args.skips):
            print(f"    skip: {v:>6}  {k}")
        for (a, b), c in rs.skip_w.most_common(args.skips):
            print(f"      skipped-pattern: {c:>5}  {a} {b}".rstrip())
        for loc, b, a in rs.samples:
            print(f"    - {loc}\n        before: ...{b}...\n        after:  ...{a}...")
    print(f"\ntotal replacements: {total}")
    if not args.apply:
        print("\n(dry-run: nothing written; re-run with --apply)")


if __name__ == "__main__":
    main()
