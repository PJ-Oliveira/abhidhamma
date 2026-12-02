#!/usr/bin/env python3
"""Apply the "Pali terms are not translated" policy, TIER 1, to the corpus ``pt`` AND ``es`` fields.

Policy (authoritative, set by the project owner): these Pali terms are NEVER translated in
Portuguese or Spanish text; the Pali word is written instead (plurals take -s in both languages):

    vedana, sanna, sati, panna, dukkha, tanha, upadana, samadhi, jhana, hiri, ottappa
    (written with their diacritics in the data: vedanā, saññā, sati, paññā, dukkha, taṇhā,
     upādāna, samādhi, jhāna, hiri, ottappa)

Everything else (paccaya, khandha, ...) belongs to later tiers and is NOT touched here;
sahajāta, sappaṭigha, pīti and paṭiccasamuppāda stay on hold.

Scope: ONLY ``pt`` and ``es`` of the segments in data/works/<work>/<part>.json.  ``pali``, ``en``,
ids, ``rend``, ``paranum`` are never touched.  Text inside HTML tags and any segment containing a
URL are never touched.

Every rule is gated on the segment's own ``pali`` field (for the ten English-source works,
whose ``pali`` holds the English original, the gate looks for the English counterpart word or the
Pali term instead).  When in doubt the segment is left alone and counted as a skip.

Gender (declared; the corpus already follows it where there is a precedent):
    feminine   vedanā, saññā, sati, paññā, taṇhā, hiri
    masculine  dukkha, upādāna, samādhi, jhāna, ottappa
Precedents measured on the existing corpus: "o/do/no jhāna" (PT 5000+) and "el/del jhāna" (ES
3000+) -> masculine; "o samādhi" / "el, del samādhi" -> masculine; "a/da paññā" (PT 55) and
"la paññā" (ES 23) -> feminine.  The others have no unambiguous precedent (very few determiners),
so the declared gender is used.  When the replaced word has the other gender, the directly adjacent
determiners/adjectives/participles are re-inflected (PT: the vetted machinery of
apply_pt_terms_policy.py; ES: the equivalent machinery below); any case that cannot be made safe
is SKIPPED and listed.

Usage:
  python3 scripts/apply_terms_policy_tier1.py              # dry-run (default)
  python3 scripts/apply_terms_policy_tier1.py --apply      # write the changes
  python3 scripts/apply_terms_policy_tier1.py --samples 12 # more before/after snippets per rule
  python3 scripts/apply_terms_policy_tier1.py --skips 25   # longer skipped-pattern tables
  python3 scripts/apply_terms_policy_tier1.py --only vedanā,jhāna   # restrict to some terms

Design (same as apply_pt_audit_fixes.py / apply_pt_terms_policy.py, whose helpers are reused):
a file is rewritten only if something changed; its serialization (indent=2 or compact) and trailing
newline are preserved byte-for-byte (a file that does not round-trip aborts the run); the script is
idempotent (rules are applied to a fix-point per segment, and every count gate is monotone, so the
second run reports zero changes).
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
import apply_pt_terms_policy as pol  # noqa: E402  (reuses apply_pt_audit_fixes as pol.base)

base = pol.base
SL, SR = base.SL, base.SR
SEED = 20261202
ENGLISH_SOURCE = pol.ENGLISH_SOURCE
PALI_CH = "āīūṃṅñṇṭḍḷṛṣśḥ"
LET = r"[\wÀ-ÿĀ-ſḀ-ỿ]"

# --------------------------------------------------------------------------
# Extra vetted vocabulary for the Portuguese machinery (extends apply_pt_terms_policy tables)
# --------------------------------------------------------------------------
pol.ADJ_F2M_EXPLICIT.update({
    "correta": "correto", "incorreta": "incorreto", "errônea": "errôneo", "erronea": "erroneo",
    "errada": "errado", "intermediária": "intermediário", "momentânea": "momentâneo",
    "profunda": "profundo", "completa": "completo", "incompleta": "incompleto", "prévia": "prévio",
    "simultânea": "simultâneo", "contínua": "contínuo", "básica": "básico", "específica": "específico",
    "verdadeira": "verdadeiro", "falsa": "falso", "perfeita": "perfeito", "direta": "direto",
    "forte": "forte", "firme": "firme", "plena": None, "preparatória": "preparatório", "nobre": "nobre",
    "devida": "devido", "mencionada": "mencionado", "meditativa": "meditativo", "ilimitada": "ilimitado",
    "tranquila": "tranquilo", "impura": "impuro", "abrangente": "abrangente", "intensa": "intenso",
    "sutil": "sutil", "dupla": "duplo", "tripla": "triplo", "habitual": "habitual", "difícil": "difícil",
    "fácil": "fácil", "ampla": "amplo", "estreita": "estreito", "elevada": "elevado", "rara": "raro",
    "conhecida": "conhecido", "comum": "comum", "própria": "próprio", "essencial": "essencial",
    "concentrada": "concentrado", "unificada": "unificado", "firmada": "firmado", "próxima": "próximo",
})
pol.CLOSED_A.update({
    "indica", "explica", "aplica", "diz", "designa", "denomina", "contém", "supera", "desfruta", "predomina",
    "desempenha", "abandona", "manifesta", "acompanha", "possa", "isso", "nisso", "aqui", "lá", "onde",
    "mesma", "primeira", "mera", "pela", "nela", "dela", "uma", "essa", "esta", "haja", "foca", "determina",
})


pol.COPULA.update({"estiver", "estiverem", "for", "forem", "fosse", "estivesse", "estaria", "seria", "serão"})
pol.ADV.update({"assim", "bem", "mal", "repetidamente", "plenamente", "claramente"})
pol.AUX.update(pol.COPULA | pol.ADV)

# --------------------------------------------------------------------------
# Spanish agreement machinery (mirror of pol.agree_f2m / pol.agree_m2f)
# --------------------------------------------------------------------------
ES_EDGE_F2M = {
    "la": "el", "las": "los", "una": "un", "unas": "unos", "esta": "este", "estas": "estos", "esa": "ese",
    "esas": "esos", "aquella": "aquel", "aquellas": "aquellos", "cuya": "cuyo", "cuyas": "cuyos",
}
ES_DET_F2M = {
    "toda": "todo", "todas": "todos", "otra": "otro", "otras": "otros", "alguna": "algún", "algunas": "algunos",
    "ninguna": "ningún", "ningunas": "ningunos", "cierta": "cierto", "ciertas": "ciertos", "misma": "mismo",
    "mismas": "mismos", "propia": "propio", "propias": "propios", "única": "único", "únicas": "únicos",
    "última": "último", "últimas": "últimos", "primera": "primer", "primeras": "primeros",
    "segunda": "segundo", "segundas": "segundos", "tercera": "tercer", "terceras": "terceros",
    "cuarta": "cuarto", "cuartas": "cuartos", "quinta": "quinto", "quintas": "quintos", "sexta": "sexto",
    "séptima": "séptimo", "octava": "octavo", "novena": "noveno", "décima": "décimo", "dicha": "dicho",
    "dichas": "dichos", "varias": "varios", "muchas": "muchos", "pocas": "pocos", "tantas": "tantos",
    "ambas": "ambos", "respectiva": "respectivo", "respectivas": "respectivos", "determinada": "determinado",
    "determinadas": "determinados", "nueva": "nuevo", "nuevas": "nuevos", "mera": "mero", "meras": "meros",
    "buena": "buen", "buenas": "buenos", "sendas": "sendos", "cuántas": "cuántos", "cuantas": "cuantos",
    "antigua": "antiguo", "antiguas": "antiguos", "sola": "solo", "pura": "puro", "puras": "puros", "recta": "recto",
    "rectas": "rectos", "correcta": "correcto", "correctas": "correctos", "incorrecta": "incorrecto",
    "falsa": "falso", "falsas": "falsos",
}
ES_EDGE_M2F = {v: k for k, v in ES_EDGE_F2M.items()}
ES_EDGE_M2F["el"] = "la"
ES_DET_M2F = {
    "todo": "toda", "todos": "todas", "otro": "otra", "otros": "otras", "algún": "alguna", "algunos": "algunas",
    "ningún": "ninguna", "cierto": "cierta", "ciertos": "ciertas", "mismo": "misma", "mismos": "mismas",
    "propio": "propia", "propios": "propias", "único": "única", "últimos": "últimas", "último": "última",
    "primer": "primera", "primero": "primera", "primeros": "primeras", "segundo": "segunda",
    "segundos": "segundas", "tercer": "tercera", "tercero": "tercera", "cuarto": "cuarta", "quinto": "quinta",
    "sexto": "sexta", "dicho": "dicha", "dichos": "dichas", "varios": "varias", "muchos": "muchas",
    "pocos": "pocas", "tantos": "tantas", "ambos": "ambas", "nuevo": "nueva", "mero": "mera",
    "buen": "buena", "cuántos": "cuántas", "cuantos": "cuantas", "pleno": "plena",
}
ES_F2M_ALL = {**ES_EDGE_F2M, **ES_DET_F2M}
ES_M2F_ALL = {**ES_EDGE_M2F, **ES_DET_M2F}
ES_PREDET = {"toda", "todas", "ambas", "sendas", "cuántas", "cuantas"}
ES_UNO = {"una": "uno", "alguna": "alguno", "ninguna": "ninguno", "varias": "varios", "muchas": "muchos",
          "pocas": "pocos", "todas": "todos", "algunas": "algunos", "ambas": "ambos", "ciertas": "ciertos"}
ES_ORDINAL_APOC = {"primera": "primer", "tercera": "tercer", "buena": "buen"}
ES_ADJ_EXPLICIT = {
    "correcta": "correcto", "incorrecta": "incorrecto", "recta": "recto", "errónea": "erróneo",
    "intermedia": "intermedio", "previa": "previo", "intermedias": "intermedios", "previas": "previos", "propia": "propio", "completa": "completo",
    "incompleta": "incompleto", "profunda": "profundo", "limitada": "limitado", "ilimitada": "ilimitado",
    "pura": "puro", "impura": "impuro", "falsa": "falso", "verdadera": "verdadero", "debida": "debido",
    "tranquila": "tranquilo", "básica": "básico", "corta": "corto", "dura": None, "fuerte": "fuerte",
    "mundana": "mundano", "supramundana": "supramundano", "meditativa": "meditativo", "momentánea": "momentáneo",
    "específica": "específico", "preparatoria": "preparatorio", "interna": "interno", "externa": "externo",
    "cercana": "cercano", "sucesiva": "sucesivo", "asociada": "asociado", "acompañada": "acompañado",
    "unida": "unido", "vinculada": "vinculado", "dotada": "dotado", "benéfica": "benéfico",
    "blanca": "blanco", "placentera": "placentero", "placenteras": "placenteros", "intensa": "intenso", "exquisita": "exquisito", "misma": "mismo", "inmediata": "inmediato", "suprema": "supremo", "sola": "solo", "firme": "firme", "plena": None, "mera": "mero", "propia": "propio",
    "ampliada": "ampliado", "expandida": "expandido", "contemplada": "contemplado", "basada": "basado",
    "dirigida": "dirigido", "alcanzada": "alcanzado", "obtenida": "obtenido", "surgida": "surgido",
    "mencionada": "mencionado", "llamada": "llamado", "denominada": "denominado", "indicada": "indicado",
    "pretendida": "pretendido", "desprovista": "desprovisto", "incondicionada": "incondicionado",
    "enseñada": "enseñado", "enseñadas": "enseñados", "figurada": "figurado", "figuradas": "figurados",
    "nacida": "nacido", "nacidas": "nacidos", "dicha": "dicho", "dichas": "dichos", "tal": "tal",
}
ES_ADJ_REGEX = [
    ("adas", "ados"), ("ada", "ado"), ("idas", "idos"), ("ida", "ido"), ("osas", "osos"), ("osa", "oso"),
    ("ivas", "ivos"), ("iva", "ivo"), ("orias", "orios"), ("oria", "orio"), ("oras", "ores"), ("ora", "or"),
    ("icas", "icos"), ("ica", "ico"), ("anas", "anos"), ("ana", "ano"), ("ectas", "ectos"), ("ecta", "ecto"),
    ("etas", "etos"), ("eta", "eto"), ("ónea", "óneo"), ("áneas", "áneos"), ("ánea", "áneo"),
    ("undas", "undos"), ("unda", "undo"),
]
ES_ADJ_REGEX_EXCLUDE = {"indica", "explica", "aplica", "clasifica", "significa", "justifica", "practica",
                        "simplifica", "califica", "especifica", "modifica", "identifica", "publica",
                        "analiza", "mejora", "ahora", "cada", "toda", "ninguna", "alguna"}
ES_CLOSED_A = {
    "tras", "enfoca", "toca", "posee", "menciona", "perfecciona", "determina", "apoya", "haga", "hubiera", "contenga", "produzca", "clasifica",
    "a", "as", "la", "las", "una", "unas", "esta", "estas", "esa", "esas", "aquella", "aquellas", "para", "hasta",
    "contra", "cada", "otra", "cuya", "cuyas", "ella", "ellas", "ya", "ha", "va", "da", "sea", "haya", "vaya",
    "tenga", "pueda", "deba", "exista", "ocurra", "surja", "cese", "toda", "ninguna", "alguna", "mi", "tu",
    "ahora", "nunca", "entonces", "aunque", "mientras", "sobre", "como", "cuando", "donde", "pero", "sino",
    "indica", "explica", "aplica", "significa", "libera", "acompaña", "supera", "escucha", "consta", "continúa",
    "sigue", "funciona", "opera", "actúa", "cesa", "llama", "denomina", "considera", "incluye", "nombra",
    "basa", "trata", "cuenta", "habla", "produce", "genera", "mantiene", "origina", "desarrolla", "cultiva",
    "practica", "alcanza", "obtiene", "logra", "abandona", "elimina", "destruye", "supera", "domina",
    "controla", "domestica", "calma", "apacigua", "fija", "centra", "dirige", "lleva", "trae", "da", "causa",
    "ayuda", "usa", "utiliza", "emplea", "completa", "inicia", "termina", "acaba", "comienza", "empieza",
    "intenta", "busca", "desea", "quiere", "necesita", "precisa", "recibe", "toma", "coge", "mira", "observa",
    "examina", "investiga", "estudia", "analiza", "enseña", "muestra", "revela", "describe", "expresa",
    "demuestra", "señala", "implica", "tiene", "ocurre", "pasa", "sucede", "queda", "resulta", "equivale",
    "corresponde", "pertenece", "relaciona", "vincula", "une", "separa", "divide", "distingue", "diferencia",
}
ES_NUMS = {"dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece",
           "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno",
           "veintiocho", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa",
           "cien", "mil", "y", "grandes", "diferentes", "demás", "restantes", "mismos"}
ES_COPULA = {"es", "son", "está", "están", "sea", "sean", "fue", "fueron", "será", "serán", "resulta",
             "resultan", "queda", "quedan", "era", "eran", "estaba", "estaban", "sería", "serían"}
ES_ADV = {"no", "también", "siempre", "solo", "sólo", "ya", "muy", "más", "aún", "todavía", "solamente",
          "totalmente", "completamente", "así", "tan", "bien", "mal"}
ES_AUX = ES_COPULA | ES_ADV | {"debe", "deben", "puede", "pueden", "ser", "estar", "sido", "haya", "hayan",
                               "ha", "han", "que", "se"}
ES_INV_PALI = {"kusala", "akusala", "sobhana", "asobhana"}
ES_PREPS = {"de", "con", "sin", "por", "para", "en", "entre", "sobre", "bajo", "hasta", "desde", "tras",
            "ante", "contra", "durante", "según", "mediante", "a", "del", "al"}
ES_PP_EDGES = {"del", "al"}  # contracted prepositions; "de la" / "a la" are flagged when merged
ES_VERB_A = re.compile(r"^[^\W\d_]+(?:aba|aban|ía|ían)$")


ES_PALI_CLUSTER = re.compile(r"[āīūṃṅṇṭḍḷṛṣśḥ]|kk|tt|pp|jj|kh|gh|jh|bh|ph|th|dh")


def es_is_paliish(w):
    lw = w.lower()
    return lw in pol.PALI_WORDS or bool(ES_PALI_CLUSTER.search(lw))


def es_suspect_fem(w):
    lw = w.lower()
    if not (lw.endswith("a") or lw.endswith("as")):
        return False
    if lw in ES_CLOSED_A or es_is_paliish(lw) or any(ch.isdigit() for ch in lw) or ES_VERB_A.match(lw):
        return False
    return True


def es_adj_f2m(lw):
    if lw in ES_ADJ_EXPLICIT:
        return ES_ADJ_EXPLICIT[lw]
    if lw in ES_ADJ_REGEX_EXCLUDE:
        return None
    for f, m in ES_ADJ_REGEX:
        if lw.endswith(f) and len(lw) > len(f) + 1:
            return lw[: -len(f)] + m
    return None


def es_f2m_prev(text, start):
    """Spanish: determiners/adjectives BEFORE a feminine noun that becomes masculine.
    Returns (edits, pos, edge, None) or (None, None, None, reason)."""
    edits, pos, first, edge = [], start, True, None
    while True:
        pt = pol.prev_token(text, pos)
        if pt is None:
            break
        s, e, tok = pt
        low = tok.lower()
        if edge is not None and low not in ES_PREDET:
            break  # beyond the determiner only "toda la", "ambas las" ... can still depend on the noun
        if low in ES_F2M_ALL:
            new = ES_F2M_ALL[low]
            if low in ES_ORDINAL_APOC and not first:
                new = {"primera": "primero", "tercera": "tercero", "buena": "buen"}[low]
            if low in ES_EDGE_F2M:
                edge = low
            if low == "la":
                pp = pol.prev_token(text, s)
                if pp and pp[2].lower() == "de":
                    edits.append((pp[0], e, pol.match_case(pp[2], "del")))
                    pos, first, edge = pp[0], False, "del"
                    continue
                if pp and pp[2].lower() == "a":
                    edits.append((pp[0], e, pol.match_case(pp[2], "al")))
                    pos, first, edge = pp[0], False, "al"
                    continue
            edits.append((s, e, pol.match_case(tok, new)))
            pos, first = s, False
            if low == "las":  # "una de las absorciones" -> "uno de los jhānas"
                pp = pol.prev_token(text, s)
                p2 = pol.prev_token(text, pp[0]) if pp and pp[2].lower() == "de" else None
                if p2 and p2[2].lower() in ES_UNO:
                    edits.append((p2[0], p2[1], pol.match_case(p2[2], ES_UNO[p2[2].lower()])))
                    pos = p2[0]
            continue
        if low in ("plena", "pleno"):
            return None, None, None, "prev: plena (sati)"
        if low in ES_NUMS and not (low == "y" and first):
            pos, first = s, False
            continue
        cv = es_adj_f2m(low) if (low not in ES_CLOSED_A and edge is None) else None
        if cv is not None and low in ES_ADJ_EXPLICIT and ES_ADJ_EXPLICIT[low] is None:
            cv = None
        if cv is not None and cv != low:
            edits.append((s, e, pol.match_case(tok, cv)))
            pos, first = s, False
            continue
        if cv is not None and cv == low:  # invariable adjective ("noble", "fuerte"): look through
            pos, first = s, False
            continue
        if first and edge is None and es_suspect_fem(tok):
            return None, None, None, "prev: " + low
        break
    return edits, pos, edge, None


def pt_f2m_prev(text, start):
    """Portuguese twin of pol.agree_f2m's preceding scan (same tables), plus: beyond the determiner only
    "toda a / todas as / ambas as" can still depend on the noun."""
    edits, pos, first, edge = [], start, True, None
    while True:
        pt = pol.prev_token(text, pos)
        if pt is None:
            break
        s, e, tok = pt
        low = tok.lower()
        if edge is not None and low not in PT_PREDET:
            break
        if low in pol.F2M:
            if low in pol.EDGE_F2M:
                edge = low
            if low == "a":
                pp = pol.prev_token(text, s)
                if pp and pp[2].lower() in pol.GOVERN_A:
                    return None, None, None, "prev: preposition 'a' after " + pp[2].lower()
            edits.append((s, e, pol.match_case(tok, pol.F2M[low])))
            pos, first = s, False
            continue
        if low in ("plena", "pleno"):
            return None, None, None, "prev: plena (sati)"
        if low in pol.NUMS and not (low == "e" and first):
            pos, first = s, False
            continue
        cv = pol.adj_f2m(low) if (low not in pol.CLOSED_A and edge is None) else None
        if cv is not None:
            edits.append((s, e, pol.match_case(tok, cv)))
            pos, first = s, False
            continue
        if first and edge is None and pol.suspect_fem(tok):
            return None, None, None, "prev: " + low
        if low in pol.COPULA:
            pp = pol.prev_token(text, s)
            if pp and pp[2].lower() == "quantas":
                edits.append((pp[0], pp[1], pol.match_case(pp[2], "quantos")))
        break
    return edits, pos, edge, None


F2M_CFG = {
    "pt": dict(aux=lambda: pol.AUX, adv=lambda: pol.ADV, conj=("e", "ou"), inv_pali=pol.INV_PALI,
               closed=lambda: pol.CLOSED_A, paliish=pol.is_paliish, adj=pol.adj_f2m, suspect=pol.suspect_fem,
               preps=lambda: pol.PREPS, pp_edges=lambda: pol.PP_EDGES, invar=lambda: PT_INVAR),
    "es": dict(aux=lambda: ES_AUX, adv=lambda: ES_ADV, conj=("y", "o", "e", "u"), inv_pali=ES_INV_PALI,
               closed=lambda: ES_CLOSED_A, paliish=es_is_paliish, adj=es_adj_f2m, suspect=es_suspect_fem,
               preps=lambda: ES_PREPS, pp_edges=lambda: ES_PP_EDGES, invar=lambda: ES_INVAR),
}
NEXT_SEP = re.compile(r"(\s*,\s*|\s+)([^\W_]+)")


def is_invariable(lang, low):
    cfg = F2M_CFG[lang]
    return low in cfg["invar"]() or bool(INVAR_SUFFIX[lang].search(low) and len(low) > 5)


def f2m_follow(lang, text, end, pos0, edge):
    """Following adjectives/participles of a feminine noun that becomes masculine: directly adjacent,
    coordinated ("a, b e c", commas allowed once a chain has started) or predicative after an auxiliary."""
    cfg = F2M_CFG[lang]
    lead = pol.prev_token(text, pos0)
    in_pp = (edge in cfg["pp_edges"]()) or (lead is not None and lead[2].lower() in cfg["preps"]())
    edits, pos, chain, steps = [], end, 0, 0
    while steps < 10:
        steps += 1
        m = NEXT_SEP.match(text, pos)
        if m is None:
            break
        if "," in m.group(1) and chain == 0:
            break
        s, e, tok = m.start(2), m.end(2), m.group(2)
        low = tok.lower()
        if low in cfg["aux"]():
            if in_pp and chain == 0 and low not in cfg["adv"]():
                break  # "na porta da mente deve ser entendida": the adjective belongs to another subject
            pos = e
            continue
        if low in cfg["conj"] and chain > 0:
            pos = e
            continue
        if low in cfg["inv_pali"]:
            pos, chain = e, chain + 1
            continue
        if low in cfg["closed"]() or cfg["paliish"](low):
            break
        conv = cfg["adj"](low)
        if conv is not None:
            if conv != low:
                edits.append((s, e, pol.match_case(tok, conv)))
            pos, chain = e, chain + 1
            continue
        if is_invariable(lang, low):  # "pacífica, sublime, obtida": invariable adjective, keep the chain
            pos, chain = e, chain + 1
            continue
        if cfg["suspect"](tok):
            return None, "follow: " + low
        break
    return edits, None


def f2m_agree(lang, text, start, end):
    ed, pos, edge, why = (pt_f2m_prev if lang == "pt" else es_f2m_prev)(text, start)
    if ed is None:
        return None, why
    ed2, why = f2m_follow(lang, text, end, pos, edge)
    if ed2 is None:
        return None, why
    return ed + ed2, None


def es_agree_m2f(text, start, end):
    """Spanish: a MASCULINE noun becomes FEMININE (determiners; any following masculine adjective -> skip)."""
    edits, pos = [], start
    while True:
        pt = pol.prev_token(text, pos)
        if pt is None:
            break
        s, e, tok = pt
        low = tok.lower()
        if low in ("del", "al"):
            edits.append((s, e, pol.match_case(tok, "de la" if low == "del" else "a la")))
            pos = s
            continue
        if low in ES_M2F_ALL:
            edits.append((s, e, pol.match_case(tok, ES_M2F_ALL[low])))
            pos = s
            continue
        if low in ES_NUMS and low != "y":
            pos = s
            continue
        break
    return edits, None


PT_CLOSED_O = {"o", "os", "do", "dos", "no", "nos", "ao", "aos", "pelo", "pelos", "como", "algo", "tudo", "isto",
               "isso", "aquilo", "muito", "pouco", "tanto", "quanto", "logo", "um", "nosso", "seu", "meu", "teu",
               "outro", "todo", "contudo", "então", "ou", "só"}
ES_CLOSED_O = {"o", "como", "todo", "poco", "mucho", "tanto", "cuanto", "pero", "luego", "sino", "ello", "esto",
               "eso", "aquello", "algo", "nada", "otro", "un", "uno", "nuestro", "mismo", "ni", "así", "tampoco"}
AUX_BY_LANG = {"pt": pol.AUX | {"terem", "ter", "sido"}, "es": ES_AUX}
CLOSED_O = {"pt": PT_CLOSED_O, "es": ES_CLOSED_O}


M2F_ADJ_SUFFIX = [("osos", "osas"), ("oso", "osa"), ("ados", "adas"), ("ado", "ada"), ("idos", "idas"), ("ido", "ida"),
                  ("ídos", "ídas"), ("ído", "ída"), ("ivos", "ivas"), ("ivo", "iva"), ("icos", "icas"),
                  ("ico", "ica"), ("anos", "anas"), ("ano", "ana"), ("ntos", "ntas")]
M2F_ADJ_EXPLICIT = {"pt": {"neutro": "neutra", "vago": "vaga", "múltiplos": "múltiplas", "múltiplo": "múltipla",
                           "primeiro": "primeira", "segundo": "segunda", "próprio": "própria",
                           "mesmo": "mesma", "mesmos": "mesmas", "outro": "outra", "outros": "outras",
                           "puro": "pura", "forte": "forte"},
                    "es": {"neutro": "neutra", "placentero": "placentera", "vago": "vaga", "múltiples": "múltiples",
                           "mismo": "misma", "propio": "propia", "puro": "pura", "otro": "otra"}}
PT_CLOSED_O |= {"quando", "enquanto", "tão", "porquanto", "ora", "mesmo_"}
ES_CLOSED_O |= {"cuando", "los", "luego", "siendo", "entonces", "hacia", "ni"}


def m2f_adj(lang, low):
    ex = M2F_ADJ_EXPLICIT[lang]
    if low in ex:
        return ex[low]
    for f, m in M2F_ADJ_SUFFIX:
        if low.endswith(f) and len(low) > len(f) + 1:
            return low[: -len(f)] + m
    return None


def m2f_follow(lang, text, start, end):
    """A MASCULINE noun becomes FEMININE: re-inflect the directly following adjectives/participles
    (regular -o/-os endings and a small vetted list); an unknown -o/-os word -> (None, reason)."""
    aux = AUX_BY_LANG[lang]
    preps = pol.PREPS if lang == "pt" else ES_PREPS
    contracted = {"do", "dos", "no", "nos", "ao", "aos", "pelo", "pelos"} if lang == "pt" else {"del", "al"}
    # is the noun phrase inside a prepositional phrase?
    pos, in_pp = start, False
    for _ in range(4):
        pt = pol.prev_token(text, pos)
        if pt is None:
            break
        low = pt[2].lower()
        if low in contracted or low in preps:
            in_pp = True
            break
        if low in (pol.M2F if lang == "pt" else ES_M2F_ALL) or low in pol.NUMS:
            pos = pt[0]
            continue
        break
    edits, pos, chain, steps = [], end, 0, 0
    while steps < 10:
        steps += 1
        m = NEXT_SEP.match(text, pos)
        if m is None:
            break
        if "," in m.group(1) and chain == 0:
            break
        s0, e0, tok = m.start(2), m.end(2), m.group(2)
        low = tok.lower()
        if low in aux:
            if in_pp and chain == 0:
                break  # the adjective belongs to another subject
            pos = e0
            continue
        if low in (("e", "ou") if lang == "pt" else ("y", "o", "e", "u")) and chain > 0:
            pos = e0
            continue
        if low in CLOSED_O[lang] or low.endswith("ndo"):
            break
        if re.search(r"(?:o|os)$", low) and not (es_is_paliish(low) if lang == "es" else pol.is_paliish(low)):
            conv = m2f_adj(lang, low)
            if conv is None:
                return None, "follow: masculine adjective/participle " + low
            if conv != low:
                edits.append((s0, e0, pol.match_case(tok, conv)))
            pos, chain = e0, chain + 1
            continue
        if chain > 0 and is_invariable(lang, low):
            pos, chain = e0, chain + 1
            continue
        break
    return edits, None


def ellipsis_check(lang, text, edits, end):
    """F->M with coordinated adjectives and an elided noun ("a concentração correta mundana e a
    supramundana"): the second conjunct would stay feminine -> skip."""
    ends = [e for s, e, _ in edits if s >= end]
    if not ends:
        return None
    last = max(ends)
    art = r"(?:a|as|uma)" if lang == "pt" else r"(?:la|las|una)"
    conj = r"(?:e|ou)" if lang == "pt" else r"(?:y|o|e|u)"
    m = re.match(r"\s+" + conj + r"\s+" + art + r"\s+([^\W\d_]+)", text[last:])
    if m:
        w = m.group(1).lower()
        isadj = (pol.adj_f2m(w) if lang == "pt" else es_adj_f2m(w)) is not None
        if isadj:
            return "follow: elliptical coordination (e a " + w + ")"
    return None


PT_PREDET = {"toda", "todas", "ambas"}
PT_INVAR = {"jovem", "forte", "firme", "nobre", "simples", "tríplice", "grande", "grandes", "igual", "breve", "suave",
            "sutil", "útil", "fácil", "difícil", "incomparável", "frágil", "excelente", "inferior", "superior", "maior",
            "menor", "melhor", "pior", "interior", "exterior", "comum", "qualquer", "tal", "mesmos", "diferentes",
            "sublime", "doce", "leve", "vulgar", "hábil", "estável", "instável"}
ES_INVAR = {"noble", "nobles", "fuerte", "firme", "simple", "triple", "incomparable", "incipiente", "grande", "grandes",
            "igual", "breve", "suave", "sutil", "útil", "fácil", "difícil", "inferior", "superior", "mayor", "menor",
            "mejor", "peor", "común", "cualquier", "tal", "joven", "diferentes", "excelente", "sublime", "dulce",
            "leve", "vulgar", "hábil", "estable", "inestable"}
INVAR_SUFFIX = {"pt": re.compile(r"(?:[áa]vel|[íi]vel|(?<!m)ente|(?<!m)entes|ais?)$"),
                "es": re.compile(r"(?:able|ible|ables|ibles|(?<!m)ente|(?<!m)entes|ales?)$")}


def skip_invariable_back(lang, text, start):
    """Move ``start`` left over invariable adjectives ("sua jovem concentração") so the determiner
    before them is still found."""
    inv = PT_INVAR if lang == "pt" else ES_INVAR
    pos = start
    for _ in range(3):
        pt = pol.prev_token(text, pos)
        if pt is None:
            break
        low = pt[2].lower()
        if low in inv or (INVAR_SUFFIX[lang].search(low) and len(low) > 5 and low not in CLOSED_O[lang]):
            pos = pt[0]
            continue
        break
    return pos


def m2f_prev(lang, text, start):
    """Preceding determiners of a noun that becomes feminine (pt: the vetted pol.agree_m2f table walk)."""
    if lang == "pt":
        ed, why = pol.agree_m2f(text, start, start, None)  # end == start: no following scan
        return ed, why
    return es_agree_m2f(text, start, start)


def agree(lang, direction, text, start, end):
    start = skip_invariable_back(lang, text, start)
    if lang == "pt":
        if direction == "f2m":
            ed, why = f2m_agree(lang, text, start, end)
            if ed is not None:
                why = ellipsis_check(lang, text, ed, end)
                if why:
                    return None, why
            return ed, why
        ed, why = m2f_prev(lang, text, start)
        if ed is None:
            return ed, why
        ed2, why = m2f_follow(lang, text, start, end)
        return (None, why) if ed2 is None else (ed + ed2, None)
    if direction == "f2m":
        ed, why = f2m_agree(lang, text, start, end)
        if ed is not None:
            why = ellipsis_check(lang, text, ed, end)
            if why:
                return None, why
        return ed, why
    ed, why = m2f_prev(lang, text, start)
    if ed is None:
        return ed, why
    ed2, why = m2f_follow(lang, text, start, end)
    return (None, why) if ed2 is None else (ed + ed2, None)


# --------------------------------------------------------------------------
# Rule definitions
# --------------------------------------------------------------------------
class Word:
    """One candidate translation: regex (WITHOUT boundaries), grammatical gender, plurality, class.

    cls "D" = distinctive (always renders the term -> only the segment gate applies);
    cls "G" = ambiguous synonym (additionally count-gated: #candidates <= #stems - #term already present).
    """

    def __init__(self, rx, gender, plural=False, cls="D", on=True, en_only=False):
        # word boundaries: no letter/hyphen neighbour; an apostrophe only blocks when glued to a letter
        # on the other side (d'água) -- so 'absorção' in single quotes still matches
        self.rx = re.compile(r"(?<![\w\-])(?<!\w['’])(" + rx + r")(?![\w\-])(?!['’]\w)", re.I)
        self.gender, self.plural, self.cls, self.on, self.en_only = gender, plural, cls, on, en_only


def W(rx, gender, plural=False, cls="D", on=True, en_only=False):
    return Word(rx, gender, plural, cls, on, en_only)


# Pali-side gate helpers -----------------------------------------------------------------
TOK = re.compile(r"[\w]+")


def toks(p):
    return TOK.findall(p.lower())


def _count(rx, p):
    return len(re.findall(rx, p))


class Rule:
    def __init__(self, term, gender, stem, en_stem, words, plural_suffix="s", pali_excl=None,
                 skip_if=None, g_extra_excl=None, stem_counter=None, term_re=None, gloss_stem=None,
                 competitor=None, guard=None):
        self.term, self.gender = term, gender
        self.stem = re.compile(stem)
        self.en_stem = re.compile(en_stem, re.I)
        self.words = words  # {"pt": [Word], "es": [Word]}
        self.pali_excl = pali_excl  # callable(pali_lower) -> reason | None (whole-segment exclusions)
        self.skip_if = skip_if  # (regex, reason): segment-wide skip
        self.g_extra_excl = g_extra_excl  # (regex, reason) applied to G words only
        self.stem_counter = stem_counter  # callable(pali_lower) -> count (default: regex findall)
        self.term_re = term_re or (re.escape(term) + "s?")
        self.gloss_stem = re.compile(gloss_stem)
        self.competitor = re.compile(competitor) if competitor else None  # other Pali stems the G words may render
        self.id = term
        self.guard = guard  # callable(lang, text, match, pali_lower) -> skip reason | None


RULES = []


def rule(*a, **k):
    r = Rule(*a, **k)
    RULES.append(r)
    return r


# ---- vedanā -----------------------------------------------------------------------------
rule("vedanā", "F", r"vedan|vedayit", r"feeling|vedan|sensation",
     {"pt": [W(r"sensação", "F"), W(r"sensações", "F", True),
             W(r"sentimento", "M", False, "G"), W(r"sentimentos", "M", True, "G")],
      "es": [W(r"sensación", "F"), W(r"sensaciones", "F", True),
             W(r"sentimiento", "M", False, "G"), W(r"sentimientos", "M", True, "G")]},
     pali_excl=lambda p: "saññāvedayita (nirodha)" if "saññāvedayit" in p else None,
     gloss_stem=r"^(?:vedan\w*|vedayit\w*)$")

# ---- saññā ------------------------------------------------------------------------------
SANNA_EXCL = re.compile(r"^(?:a|na|neva)saññ|nāsaññ|saññoj|saññāvedayit")


def sanna_excl(p):
    for t in toks(p):
        if "saññāvedayit" in t:
            return "saññāvedayita (nirodha) token"
        if "nevasaññ" in t or "nāsaññ" in t:
            return "nevasaññānāsaññā token"
        if "saññoj" in t:
            return "saññojana token"
        if SANNA_EXCL.search(t):
            return "a-saññā / asaññasatta / asaññī token"
    return None


rule("saññā", "F", r"sañ+[aāiī]|saññ", r"percept|sañ+[aā]|sanna",
     {"pt": [W(r"percepção", "F"), W(r"percepções", "F", True)],
      "es": [W(r"percepción", "F"), W(r"percepciones", "F", True)]},
     pali_excl=sanna_excl, gloss_stem=r"^sañ\w*$")

# ---- sati -------------------------------------------------------------------------------
SATI_TOK = re.compile(r"^a?sati|(?:sammā|micchā|gatā|ānāpāna|ānāpānā|paramā|parama|muṭṭha|upaṭṭhita)s{1,2}ati")


def sati_count(p):
    return sum(1 for t in toks(p) if SATI_TOK.search(t))


rule("sati", "F", r"sati", r"mindful|\bsati\b|satipa[ṭt]+h[aā]na",
     {"pt": [W(r"atenção\s+plena", "F"), W(r"plena\s+atenção", "F"), W(r"consciência\s+plena", "F"),
             W(r"plena\s+consciência", "F", False, "D", False), W(r"mindfulness", "M"),
             W(r"lembranças?", "F", False, "G", False)],
      "es": [W(r"atención\s+plena", "F"), W(r"plena\s+atención", "F"), W(r"conciencia\s+plena", "F"),
             W(r"plena\s+conciencia", "F", False, "D", False), W(r"mindfulness", "M")]},
     stem_counter=sati_count, gloss_stem=r"^(?:sati\w*|sammāsati\w*)$")

# ---- paññā ------------------------------------------------------------------------------
PANNA_BAD = re.compile(r"paññatt|paññāpe|paññāpan|paññāpit|paññāyat|paññāyan|paññāyi|paññāpay(?!og)")


def panna_excl(p):
    if PANNA_BAD.search(p):
        return "paññatti/paññāpeti/paññāyati token"
    return None


rule("paññā", "F", r"paññ", r"wisdom|pa[ñn]+[aā]\b|pa[ñn]+indriya",
     {"pt": [W(r"sabedoria", "F"), W(r"sabedorias", "F", True)],
      "es": [W(r"sabiduría", "F"), W(r"sabidurías", "F", True)]},
     pali_excl=panna_excl, gloss_stem=r"^paññ\w*$")

# ---- dukkha -----------------------------------------------------------------------------
def dukkha_guard(lang, text, m, pali):
    # "sofrimento mental" in a list with pain and grief renders domanassa, not dukkha
    nt = pol.next_token(text, m.end())
    if nt and nt[2].lower() in ("mental", "mentais") and "domanass" in pali:
        return "'sofrimento/sufrimiento mental' next to domanassa (renders domanassa)"
    return None


rule("dukkha", "M", r"dukkh", r"suffer|dukkha",
     {"pt": [W(r"sofrimento", "M"), W(r"sofrimentos", "M", True)],
      "es": [W(r"sufrimiento", "M"), W(r"sufrimientos", "M", True)]},
     gloss_stem=r"^dukkh\w*$", guard=dukkha_guard)

# ---- taṇhā ------------------------------------------------------------------------------
TANHA_G_EXCL = (re.compile(r"chand|kām|icch|abhijjh|lobh|rāg|nandi|nikant|pihā|pema|sneha|āsā|patthan|ajjhosān"
                           r"|abhinand|abhilās|ākaṅkh|ākankh|kāmacchand"),
                "pali has chanda/kāma/icchā/abhijjhā/lobha/rāga-type word")
rule("taṇhā", "F", r"taṇh", r"craving|ta[ṇn]h",
     {"pt": [W(r"sede", "F"), W(r"sedes", "F", True),
             W(r"desejo", "M", False, "G"), W(r"desejos", "M", True, "G"),
             W(r"anseio", "M", False, "G", True, True), W(r"anseios", "M", True, "G", True, True),
             W(r"ânsia", "F", False, "G", True, True), W(r"ânsias", "F", True, "G", True, True)],
      "es": [W(r"sed", "F"),
             W(r"deseo", "M", False, "G"), W(r"deseos", "M", True, "G"),
             W(r"anhelo", "M", False, "G", True, True), W(r"anhelos", "M", True, "G", True, True),
             W(r"ansia", "F", False, "G", True, True), W(r"ansias", "F", True, "G", True, True)]},
     skip_if=(re.compile(r"upādān|upadan|clinging"), "segment also has upādāna (taṇhā+upādāna)"),
     g_extra_excl=TANHA_G_EXCL, gloss_stem=r"^taṇh\w*$")

# ---- upādāna ----------------------------------------------------------------------------
rule("upādāna", "M", r"upādān", r"clinging|upādān|upadan",
     {"pt": [W(r"apego", "M", False, "G"), W(r"apegos", "M", True, "G"),
             W(r"agarramento", "M", False, "G"), W(r"agarramentos", "M", True, "G"),
             W(r"apropriação", "F", False, "G"), W(r"apropriações", "F", True, "G")],
      "es": [W(r"apego", "M", False, "G"), W(r"apegos", "M", True, "G"),
             W(r"aferramiento", "M", False, "G"), W(r"aferramientos", "M", True, "G")]},
     skip_if=(re.compile(r"taṇh|craving|tanha"), "segment also has taṇhā (taṇhā+upādāna)"),
     gloss_stem=r"^upādān\w*$",
     competitor=r"ālay|rāg|nandi|pariggah|ajjhosān|allīy|abhinives|gantha|mamāy|sārāg")

# ---- samādhi ----------------------------------------------------------------------------
rule("samādhi", "M", r"samādh|samāhit", r"concentrat|sam[aā]dhi",
     {"pt": [W(r"concentração", "F", False, "G"), W(r"concentrações", "F", True, "G")],
      "es": [W(r"concentración", "F", False, "G"), W(r"concentraciones", "F", True, "G")]},
     gloss_stem=r"^samādh\w*$", competitor=r"ekaggat|samatha")

# ---- jhāna ------------------------------------------------------------------------------
rule("jhāna", "M", r"jhān", r"jh[aā]na|absorption",
     {"pt": [W(r"absorção", "F", False, "G"), W(r"absorções", "F", True, "G"),
             W(r"transe", "M", False, "G", False), W(r"transes", "M", True, "G", False)],
      "es": [W(r"absorción", "F", False, "G"), W(r"absorciones", "F", True, "G")]},
     gloss_stem=r"^jhān\w*$", competitor=r"appan|appeti|appit|samāpatt|samāpajj|samāpann|samāpaj")

# ---- hiri / ottappa ---------------------------------------------------------------------
rule("hiri", "F", r"hir[iī]", r"shame|hir[iī]",
     {"pt": [W(r"vergonha\s+moral", "F"), W(r"vergonhas\s+morais", "F", True)],
      "es": [W(r"vergüenza\s+moral", "F"), W(r"vergüenzas\s+morales", "F", True),
             W(r"pudor", "M", False, "G", False)]},
     gloss_stem=r"^hir[iī]\w*$")

rule("ottappa", "M", r"ottapp", r"dread|moral fear|fear of wrong|ottapp",
     {"pt": [W(r"temor\s+moral", "M"), W(r"temores\s+morais", "M", True)],
      "es": [W(r"temor\s+moral", "M"), W(r"temores\s+morales", "M", True), W(r"miedo\s+moral", "M"),
             W(r"miedos\s+morales", "M", True)]},
     gloss_stem=r"^ottapp\w*$")

for _r in RULES:
    _r.term_pat = re.compile(r"(?<![\w" + PALI_CH + r"])" + _r.term_re + r"(?![\w" + PALI_CH + r"])", re.I)

# --------------------------------------------------------------------------
# Stats container
# --------------------------------------------------------------------------


class Stat(pol.RS):
    pass


PASS = 0  # skips are counted only in the first pass of a segment


def skip(st, key, n=1):
    if PASS == 0:
        st.skip[key] += n


def apply_edits(text, edits):
    return pol.apply_edits(text, edits)


def commit(st, work, loc, text, actions, rng, cap):
    accepted, applied = [], []
    for edits in actions:
        if any(pol._overlap(e, o) and e != o for e in edits for o in accepted):
            skip(st, "overlap with a neighbouring edit")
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
        inside = [(s, e, n) for s, e, n in accepted if s >= a and e <= b]
        st.sample(rng, cap, loc, text[a:b].replace("\n", " "),
                  apply_edits(text[a:b], [(s - a, e - a, n) for s, e, n in inside]).replace("\n", " "))
    st.by_work[work] += len(applied)
    st.segs[work] += 1
    return new


ARTICLES = {"pt": r"(?:as|os|a|o|das|dos|da|do|na|no)", "es": r"(?:las|los|la|el|del)"}


def gloss_before(lang, term_re, text, start, end):
    """"vedanā (sensação)" -> the candidate is a translation gloss of the term: drop it."""
    m = re.search(r"(" + term_re + r")(\s+)\(\s*(?:" + ARTICLES[lang] + r"\s+)?$", text[max(0, start - 60):start], re.I)
    if not m or not text.startswith(")", end):
        return None
    off = max(0, start - 60)
    return (off + m.end(1), end + 1, "")


def term_form(rule_, word, matched):
    t = rule_.term + ("s" if word.plural else "")
    if matched.isupper() and len(matched.replace(" ", "")) > 2:
        return t.upper()
    return pol.match_case(matched, t)


def stems_of(rule_, pali, work):
    p = pali.lower()
    if work in ENGLISH_SOURCE:
        n = len(rule_.en_stem.findall(p))
        return n
    if rule_.stem_counter:
        return rule_.stem_counter(p)
    return len(rule_.stem.findall(p))


def gate(rule_, seg, work):
    """Segment-level gate.  Returns (n_stems, reason)."""
    pali = seg.get("pali") or ""
    p = pali.lower()
    if work in ENGLISH_SOURCE:
        n = stems_of(rule_, pali, work)
        if n == 0:
            return 0, "english source lacks the term/counterpart"
        if rule_.skip_if and rule_.skip_if[0].search(p):
            return 0, rule_.skip_if[1]
        if rule_.term == "saññā" and re.search(r"non-?perception|neither perception|unconscious", p):
            return 0, "a-saññā context (english source)"
        if rule_.term == "vedanā" and not re.search(r"feeling|vedan", p):
            return 0, "english source: 'sensation' without 'feeling'"
        return n, None
    if rule_.pali_excl:
        why = rule_.pali_excl(p)
        if why:
            return 0, why
    if rule_.skip_if and rule_.skip_if[0].search(p):
        return 0, rule_.skip_if[1]
    n = stems_of(rule_, pali, work)
    if n == 0:
        return 0, "pali has no stem"
    return n, None


EN_STOP = {"of", "the", "and", "in", "to", "for", "with", "its", "on", "a", "is", "way", "path", "sutta", "satipatthana"}
PAREN = re.compile(r"\([^)]*\)")
# optional closing quote, optional ONE adjective ("dukkha físico (dukkha)"), then "(term)"
GLOSS_AFTER = re.compile(r"([”\"'»’]*)(\s+(?!(?:e|ou|y|o|de|da|do|em|que)\b)[^\W\d_]+)?(\s*)\(\s*(?:<i>)?([^\W\d_]+)(?:</i>)?\s*\)")


def term_present(rule_, text):
    return len(rule_.term_pat.findall(PAREN.sub("", text)))


def run_rule(rule_, lang, seg, text, work, loc, stats, rng, cap, rid_skip):
    """Apply one rule to the ``lang`` text of one segment; returns the new text."""
    words = [w for w in rule_.words[lang] if w.on]
    spans = base._tag_spans(text)
    cands = []
    st = stats[(rule_.id, lang)]
    en_work = work in ENGLISH_SOURCE
    for w in words:
        for m in w.rx.finditer(text):
            if base._in_tag(m.start(), spans):
                continue
            if w.en_only and not en_work:
                skip(st, "synonym (anseio/anhelo/ânsia/ansia) only confirmed in the english-source works")
                continue
            cands.append((m, w))
    if not cands:
        return text
    n_all = len(cands)
    if "http" in text:
        skip(st, "segment has http", n_all)
        return text
    stems, why = gate(rule_, seg, work)
    if why:
        skip(st, why, n_all)
        rid_skip[(rule_.id, lang, why)] += n_all
        return text
    pali = (seg.get("pali") or "").lower()
    english = work in ENGLISH_SOURCE
    cands.sort(key=lambda x: x[0].start())
    # ---- glosses first: a translation gloss of the term is always collapsed, never counted ------------
    info = []
    for m, w in cands:
        gl = gloss_before(lang, rule_.term_re, text, m.start(), m.end())
        extra = None
        if gl is None:
            gm = GLOSS_AFTER.match(text, m.end())
            if gm:
                low = gm.group(4).lower()
                if rule_.gloss_stem.match(low):
                    keep = len(gm.group(1) or "") + len(gm.group(2) or "")  # closing quote / one adjective stay
                    extra = (m.end() + keep, gm.end(), "")
                elif (low in pali and pol.is_paliish(low) and not english and not gm.group(2)
                      and not rule_.stem.search(low)):
                    extra = "SKIP:" + low
        info.append((m, w, gl, extra))
    live = [(m, w) for m, w, gl, ex in info if gl is None and not isinstance(ex, tuple)]
    n_dist = sum(1 for m, w in live if w.cls == "D")
    g_cands = [(m, w) for m, w in live if w.cls == "G"]
    g_ok, g_reason = True, None
    if g_cands:
        if rule_.g_extra_excl and not english and rule_.g_extra_excl[0].search(pali):
            g_ok, g_reason = False, rule_.g_extra_excl[1]
        elif rule_.g_extra_excl and english and re.search(
                r"desire|chanda|greed|lust|\bwant|\bwish|hope|attachment|kāma|sensual", pali):
            g_ok, g_reason = False, "english source has desire/greed/wish word"
    acts = []
    for m, w, gl, extra in info:
        word = m.group(1)
        if gl is not None:
            acts.append([gl])
            st.extra["gloss dropped (term (X) -> term)"] += 1
            continue
        if isinstance(extra, str):
            skip(st, "gloss with another Pali word")
            st.skip_w[("gloss (" + extra[5:] + ")", word.lower())] += 1
            continue
        if rule_.guard and not english:
            why_g = rule_.guard(lang, text, m, pali)
            if why_g:
                skip(st, why_g)
                continue
        # ---- ambiguous class gates ---------------------------------------------------------------
        if w.cls == "G" and not isinstance(extra, tuple):  # (a "(term)" gloss right after = pure translation gloss)
            if not g_ok:
                skip(st, g_reason)
                continue
            comp = len(rule_.competitor.findall(pali)) if (rule_.competitor and not english) else 0
            if len(g_cands) > max(0, stems - n_dist - term_present(rule_, text) - comp):
                skip(st, "more candidates than stems in pali (count gate)")
                continue
        if word.lower() == "mindfulness":
            ctx = text[max(0, m.start() - 25):m.start()].lower().split()[-2:] + text[m.end():m.end() + 25].lower().split()[:2]
            if any(t.strip(":,.;()\"“”'") in EN_STOP for t in ctx):
                skip(st, "english title/phrase around 'mindfulness'")
                continue
        # ---- neighbours that already are the Pali term -------------------------------------------
        pt, nt = pol.prev_token(text, m.start()), pol.next_token(text, m.end())
        if (pt and rule_.term_pat.fullmatch(pt[2])) or (nt and rule_.term_pat.fullmatch(nt[2])):
            skip(st, "adjacent to the Pali term already")
            continue
        # ---- agreement ----------------------------------------------------------------------------
        edits = []
        if w.gender != rule_.gender:
            direction = "f2m" if w.gender == "F" else "m2f"
            ed, why2 = agree(lang, direction, text, m.start(), m.end())
            if ed is None:
                key = "agreement (%s): %s" % (direction, why2.split(":")[0])
                skip(st, key)
                st.skip_w[(why2, word.lower())] += 1
                continue
            edits.extend(ed)
        if extra:
            edits.append(extra)
        edits.append((m.start(), m.end(), term_form(rule_, w, word)))
        acts.append(edits)
    return commit(st, work, loc, text, acts, rng, cap)


# --------------------------------------------------------------------------
# Driver
# --------------------------------------------------------------------------


def process(apply, cap, rng, only):
    global PASS
    rules = [r for r in RULES if not only or r.term in only]
    stats = {(r.id, lang): Stat(r.id + "/" + lang, "") for r in rules for lang in ("pt", "es")}
    gate_skips = Counter()
    fstats = Counter()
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
            for lang in ("pt", "es"):
                orig = seg.get(lang)
                if not isinstance(orig, str) or not orig:
                    continue
                loc = f"{work}/{path.stem} id={seg.get('id')} [{lang}]"
                text = orig
                for PASS in range(6):
                    before = text
                    for r in rules:
                        text = run_rule(r, lang, seg, text, work, loc, stats, rng, cap, gate_skips)
                    if text == before:
                        break
                if text != orig:
                    seg[lang] = text
                    changed = True
                    fstats["segments_changed_" + lang] += 1
        PASS = 0
        fstats["files_scanned"] += 1
        if changed:
            fstats["files_changed"] += 1
            if apply:
                base.write_text(path, json.dumps(data, ensure_ascii=False, **kw) + trail)
    return rules, stats, fstats, gate_skips


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--dry-run", action="store_true", help="report only (default)")
    g.add_argument("--apply", action="store_true", help="write the changes")
    ap.add_argument("--samples", type=int, default=8, help="before/after snippets per rule and language")
    ap.add_argument("--skips", type=int, default=10, help="rows in the skipped-pattern tables")
    ap.add_argument("--only", default="", help="comma-separated terms to process (default: all tier-1 terms)")
    ap.add_argument("--works-dir", default="", help="alternative corpus directory (testing on a copy)")
    args = ap.parse_args()
    if args.works_dir:
        base.WORKS_DIR = Path(args.works_dir).resolve()
    only = {t for t in args.only.split(",") if t}
    print(f"mode: {'APPLY' if args.apply else 'DRY-RUN'}")
    rng = random.Random(SEED)
    rules, stats, fst, _gs = process(args.apply, args.samples, rng, only)
    print(f"\n== corpus: {fst['files_scanned']} files scanned, {fst['files_changed']} files "
          f"{'rewritten' if args.apply else 'would change'}; segments changed: pt={fst['segments_changed_pt']} "
          f"es={fst['segments_changed_es']}")
    total = Counter()
    for r in rules:
        for lang in ("pt", "es"):
            st = stats[(r.id, lang)]
            n = sum(st.by_work.values())
            total[lang] += n
            print(f"\n[{r.term} / {lang}] gender {r.gender}; applied: {n} replacements in "
                  f"{sum(st.segs.values())} segments; skipped: {sum(st.skip.values())}")
            if n:
                print("    per work: " + ", ".join(f"{w}={c}" for w, c in sorted(st.by_work.items())))
            for k, v in st.extra.items():
                print(f"    note: {k} x{v}")
            for k, v in st.skip.most_common(args.skips):
                print(f"    skip: {v:>6}  {k}")
            for (a, b), c in st.skip_w.most_common(args.skips):
                print(f"      skipped-pattern: {c:>5}  {a} | {b}")
            for loc, b, a in st.samples:
                print(f"    - {loc}\n        before: ...{b}...\n        after:  ...{a}...")
    print(f"\ntotal replacements: pt={total['pt']} es={total['es']}")
    if not args.apply:
        print("\n(dry-run: nothing written; re-run with --apply)")


if __name__ == "__main__":
    main()
