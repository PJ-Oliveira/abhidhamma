#!/usr/bin/env python3
"""Builds and validates the structured 24-chapter Abhidhammāvatāra study/game dataset.

Reads authentic segments directly from data/works/abhidhammavatara/ (Mūla,
Purāṇa-ṭīkā, and Abhinava-ṭīkā / Abhidhammatthavikāsinī), aligns them across
all 24 paricchedas (4 Macro-Acts), compiles 3-layer exegetical units, 4-dimensional
SRS cards, and all 4 tailored game modes, and writes the public dataset to
data/srs/abhidhammavatara_dataset.json.
"""

from __future__ import annotations

import datetime
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))

from avatara_chapters.curated_games import (
    CODANA_ARENA_CHALLENGES,
    EKAVIDHADI_MATRIX_CHALLENGES,
    LAKKHANA_UPAMA_CHALLENGES,
)
from avatara_chapters.metadata import CHAPTERS_META, MACRO_ACTS

WORKS_DIR = ROOT / "data" / "works" / "abhidhammavatara"
OUTPUT_DATASET = ROOT / "data" / "srs" / "abhidhammavatara_dataset.json"
LANGS = ("pt", "en", "es")


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"</p>\s*<p[^>]*>", "\n", raw)
    text = re.sub(r"<br\s*/?>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"[ \t]+", " ", text)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    return "\n".join(lines).strip()


def trim_text(raw: str, max_chars: int = 620) -> str:
    cleaned = strip_html(raw)
    if len(cleaned) <= max_chars:
        return cleaned
    cut = cleaned[:max_chars].rsplit(" ", 1)[0]
    return cut.rstrip(" ,;:") + "…"


def load_corpus():
    mula_by_id: dict[int, dict] = {}
    for i in range(4):
        path = WORKS_DIR / f"mula__{i}.json"
        with path.open(encoding="utf-8") as fh:
            for seg in json.load(fh):
                sid = seg.get("id")
                if isinstance(sid, int) and sid <= 3206:
                    mula_by_id[sid] = seg

    tika_by_id: dict[int, dict] = {}
    for i in range(3):
        path = WORKS_DIR / f"tika__{i}.json"
        with path.open(encoding="utf-8") as fh:
            for seg in json.load(fh):
                sid = seg.get("id")
                if isinstance(sid, int):
                    tika_by_id[sid] = seg

    return mula_by_id, tika_by_id


def pick_segments(
    by_id: dict[int, dict],
    start: int,
    end: int,
    rend_filter: tuple[str, ...] | None = None,
    min_pali_len: int = 30,
) -> list[dict]:
    out = []
    for sid in range(start, end + 1):
        seg = by_id.get(sid)
        if not seg:
            continue
        rend = str(seg.get("rend") or "")
        if rend_filter and not any(r in rend for r in rend_filter):
            continue
        pali = strip_html(str(seg.get("pali") or ""))
        if len(pali) < min_pali_len:
            continue
        if all(str(seg.get(lang) or "").strip() for lang in LANGS):
            out.append(seg)
    return out


def to_excerpt(seg: dict, layer: str, max_chars: int = 680) -> dict:
    return {
        "segId": int(seg["id"]),
        "layer": layer,
        "rend": str(seg.get("rend") or "bodytext"),
        "pali": trim_text(str(seg.get("pali") or ""), max_chars),
        "text": {
            lang: trim_text(str(seg.get(lang) or ""), max_chars)
            for lang in LANGS
        },
    }


def pick_three_positions(items: list[dict]) -> list[dict]:
    if not items:
        return []
    n = len(items)
    if n == 1:
        return [items[0], items[0], items[0]]
    if n == 2:
        return [items[0], items[1], items[1]]
    return [items[0], items[n // 2], items[-1]]


def extract_pali_tokens(gatha_text: str) -> list[str]:
    words = re.findall(r"[A-Za-zĀāĪīŪūṄṅÑñṬṭḌḍṆṇḶḷṂṃṁ]+", gatha_text)
    candidates = [w for w in words if len(w) >= 5]
    seen: list[str] = []
    for w in candidates:
        if w not in seen:
            seen.append(w)
    return seen


def build_gatha_forge_for_chapter(
    ch: dict,
    mula_by_id: dict[int, dict],
    tika_by_id: dict[int, dict],
) -> list[dict]:
    chapter_num = ch["chapter"]
    gathas = pick_segments(
        mula_by_id,
        ch["mulaSegStart"],
        ch["mulaSegEnd"],
        rend_filter=("gatha",),
        min_pali_len=45,
    )
    if not gathas:
        gathas = pick_segments(
            mula_by_id,
            ch["mulaSegStart"],
            ch["mulaSegEnd"],
            rend_filter=("bodytext",),
            min_pali_len=55,
        )

    purana_segs = pick_segments(
        tika_by_id,
        ch["puranaSegStart"],
        ch["puranaSegEnd"],
        rend_filter=("bodytext",),
        min_pali_len=35,
    )
    abhinava_segs = pick_segments(
        tika_by_id,
        ch["abhinavaSegStart"],
        ch["abhinavaSegEnd"],
        rend_filter=("bodytext",),
        min_pali_len=35,
    )
    all_tika_segs = abhinava_segs + purana_segs

    # Pool of chapter vocabulary for distractors
    chapter_vocab: list[str] = []
    for seg in gathas[:12]:
        for tok in extract_pali_tokens(strip_html(str(seg.get("pali") or ""))):
            if tok not in chapter_vocab:
                chapter_vocab.append(tok)

    fallback_vocab = [
        "cittaṃ", "cetasikaṃ", "rūpaṃ", "nibbānaṃ", "vipāko", "paccayo",
        "ārammaṇaṃ", "bhavaṅgaṃ", "paṭisandhi", "kilesā", "visuddhi", "samādhi",
    ]
    for w in fallback_vocab:
        if w not in chapter_vocab:
            chapter_vocab.append(w)

    # Pick up to 2 distinct gāthās (beginning & later in chapter)
    chosen = [gathas[0]]
    if len(gathas) >= 3:
        chosen.append(gathas[len(gathas) // 2])
    elif len(gathas) == 2:
        chosen.append(gathas[1])

    challenges: list[dict] = []
    for idx, seg in enumerate(chosen, start=1):
        pali_clean = trim_text(str(seg.get("pali") or ""), 320)
        tokens = extract_pali_tokens(pali_clean)
        missing = tokens[:2] if len(tokens) >= 2 else (tokens[:1] or ["dhammaṃ"])

        masked = pali_clean
        for m_idx, tok in enumerate(missing, start=1):
            masked = re.sub(rf"\b{re.escape(tok)}\b", f"___[{m_idx}]___", masked, count=1)

        distractors = [w for w in chapter_vocab if w not in missing][:3]
        # Deterministic option ordering (interleaved so correct answer isn't always first)
        options = sorted(set(missing + distractors), key=lambda s: (len(s) % 3, s.lower()))

        tika_match = all_tika_segs[(idx - 1) % len(all_tika_segs)] if all_tika_segs else None
        correct_tika_loc = (
            {lang: trim_text(str(tika_match.get(lang) or ""), 220) for lang in LANGS}
            if tika_match
            else {
                "pt": f"Exegese da Ṭīkā sobre {ch['paliSubhead']}: {ch['focus']['pt']}",
                "en": f"Ṭīkā exegesis on {ch['paliSubhead']}: {ch['focus']['en']}",
                "es": f"Exégesis de la Ṭīkā sobre {ch['paliSubhead']}: {ch['focus']['es']}",
            }
        )

        # Build two plausible wrong Ṭīkā distractors from other chapters' foci
        other_ch_a = CHAPTERS_META[(chapter_num + 5) % 24]
        other_ch_b = CHAPTERS_META[(chapter_num + 12) % 24]
        wrong_a = {
            "pt": f"Comentário referente a {other_ch_a['paliSubhead']}: {other_ch_a['focus']['pt']}",
            "en": f"Commentary addressing {other_ch_a['paliSubhead']}: {other_ch_a['focus']['en']}",
            "es": f"Comentario referido a {other_ch_a['paliSubhead']}: {other_ch_a['focus']['es']}",
        }
        wrong_b = {
            "pt": f"Comentário referente a {other_ch_b['paliSubhead']}: {other_ch_b['focus']['pt']}",
            "en": f"Commentary addressing {other_ch_b['paliSubhead']}: {other_ch_b['focus']['en']}",
            "es": f"Comentario referido a {other_ch_b['paliSubhead']}: {other_ch_b['focus']['es']}",
        }

        correct_pos = (chapter_num + idx) % 3
        tika_options = [wrong_a, wrong_b]
        tika_options.insert(correct_pos, correct_tika_loc)

        challenge = {
            "id": f"gf_ch{chapter_num:02d}_{idx}",
            "chapter": chapter_num,
            "paliGatha": pali_clean,
            "maskedGatha": masked,
            "missingTokens": missing,
            "tokenOptions": options,
            "translation": {lang: trim_text(str(seg.get(lang) or ""), 280) for lang in LANGS},
            "tikaPrompt": {
                "pt": f"Qual passagem da Purāṇa-ṭīkā / Vikāsinī corresponde a este verso do Cap. {chapter_num} ({ch['paliSubhead']})?",
                "en": f"Which Purāṇa-ṭīkā / Vikāsinī gloss corresponds to this Ch. {chapter_num} ({ch['paliSubhead']}) stanza?",
                "es": f"¿Qué glosa de Purāṇa-ṭīkā / Vikāsinī corresponde a este verso del Cap. {chapter_num} ({ch['paliSubhead']})?",
            },
            "tikaOptions": tika_options,
            "correctTikaIndex": correct_pos,
            "explanation": {
                "pt": f"Verso-âncora do Cap. {chapter_num} ({ch['paliSubhead']}): os termos {', '.join(missing)} condensam a doutrina comentada na Ṭīkā.",
                "en": f"Anchor stanza of Ch. {chapter_num} ({ch['paliSubhead']}): the terms {', '.join(missing)} condense the doctrine unpacked by the Ṭīkā.",
                "es": f"Verso clave del Cap. {chapter_num} ({ch['paliSubhead']}): los términos {', '.join(missing)} condensan la doctrina comentada en la Ṭīkā.",
            },
            "mulaSegId": int(seg["id"]),
        }
        if tika_match:
            challenge["tikaSegId"] = int(tika_match["id"])
        challenges.append(challenge)

    return challenges


def build_units_and_cards(mula_by_id: dict[int, dict], tika_by_id: dict[int, dict]):
    units: list[dict] = []
    cards: list[dict] = []
    gatha_forge: list[dict] = []

    stage_labels = [
        (
            {"pt": "Abertura & Verso-Âncora", "en": "Opening & Anchor Stanza", "es": "Apertura y Verso Clave"},
            {"pt": "Exposição inaugural do capítulo ligando o verso-raiz do Mūla às glosas da Purāṇa-ṭīkā e da Vikāsinī.", "en": "Opening exposition linking the root Mūla stanza to Purāṇa-ṭīkā and Vikāsinī glosses.", "es": "Exposición inaugural vinculando el verso raíz del Mūla con Purāṇa-ṭīkā y Vikāsinī."},
        ),
        (
            {"pt": "Núcleo Analítico & Classificação", "en": "Analytical Core & Classification", "es": "Núcleo Analítico y Clasificación"},
            {"pt": "Desenvolvimento técnico de Ācariya Buddhadatta com o aprofundamento dos comentários sobre termos e métodos.", "en": "Technical development by Ācariya Buddhadatta with commentarial expansion on terms and methods.", "es": "Desarrollo técnico de Ācariya Buddhadatta con la ampliación de los comentarios sobre términos y métodos."},
        ),
        (
            {"pt": "Síntese Doutrinária & Chave do Comentário", "en": "Doctrinal Synthesis & Commentarial Key", "es": "Síntesis Doctrinal y Clave del Comentario"},
            {"pt": "Fechamento do pariccheda consolidando a articulação entre texto-raiz e aparato exegético.", "en": "Closing consolidation integrating the root text with its twofold commentarial apparatus.", "es": "Cierre del pariccheda integrando el texto raíz con su aparato exegético."},
        ),
    ]

    for ch in CHAPTERS_META:
        cnum = ch["chapter"]
        mula_gathas = pick_segments(mula_by_id, ch["mulaSegStart"], ch["mulaSegEnd"], ("gatha",), 35)
        mula_prose = pick_segments(mula_by_id, ch["mulaSegStart"], ch["mulaSegEnd"], ("bodytext",), 40)
        mula_all = pick_segments(mula_by_id, ch["mulaSegStart"], ch["mulaSegEnd"], None, 30)

        purana_all = pick_segments(tika_by_id, ch["puranaSegStart"], ch["puranaSegEnd"], ("bodytext", "gatha"), 30)
        abhinava_all = pick_segments(tika_by_id, ch["abhinavaSegStart"], ch["abhinavaSegEnd"], ("bodytext", "gatha"), 30)

        u1_mula = mula_gathas[0] if mula_gathas else mula_all[0]
        u2_mula = mula_prose[len(mula_prose) // 2] if mula_prose else mula_all[len(mula_all) // 2]
        u3_mula = mula_all[-1]

        mula_triad = [u1_mula, u2_mula, u3_mula]
        purana_triad = pick_three_positions(purana_all)
        abhinava_triad = pick_three_positions(abhinava_all)

        ch_unit_ids: list[str] = []
        for order_idx in range(3):
            uid = f"u_ch{cnum:02d}_{order_idx + 1}"
            ch_unit_ids.append(uid)
            m_seg = mula_triad[order_idx]
            p_seg = purana_triad[order_idx] if order_idx < len(purana_triad) else None
            a_seg = abhinava_triad[order_idx] if order_idx < len(abhinava_triad) else None

            lbl, desc = stage_labels[order_idx]
            unit_obj = {
                "id": uid,
                "chapter": cnum,
                "order": order_idx + 1,
                "title": {
                    lang: f"Cap. {cnum}.{order_idx + 1} — {lbl[lang]}" if lang != "en" else f"Ch. {cnum}.{order_idx + 1} — {lbl[lang]}"
                    for lang in LANGS
                },
                "paliHeading": f"{ch['paliSubhead']} · §{m_seg['id']}",
                "summary": {
                    lang: f"{desc[lang]} ({ch['focus'][lang]})"
                    for lang in LANGS
                },
                "mulaExcerpt": to_excerpt(m_seg, "mula"),
                "exegeticalBridge": {
                    "pt": f"Observe como a Purāṇa-ṭīkā fornece a glosa lexical concisa de {ch['paliSubhead']} enquanto a Abhidhammatthavikāsinī expande as distinções lógicas e os paralelos canônicos.",
                    "en": f"Notice how the Purāṇa-ṭīkā supplies the concise lexical gloss for {ch['paliSubhead']} while the Abhidhammatthavikāsinī expands logical distinctions and canonical parallels.",
                    "es": f"Observa cómo la Purāṇa-ṭīkā ofrece la glosa léxica concisa de {ch['paliSubhead']} mientras la Abhidhammatthavikāsinī amplía distinciones lógicas y paralelos canónicos.",
                },
            }
            if p_seg:
                unit_obj["puranaExcerpt"] = to_excerpt(p_seg, "purana_tika")
            if a_seg:
                unit_obj["abhinavaExcerpt"] = to_excerpt(a_seg, "abhinava_tika")

            units.append(unit_obj)

        # Build 4 SRS cards per chapter (1 per StudyDimension)
        m1, m2, m3 = mula_triad
        p1 = purana_triad[0] if purana_triad else None
        a1 = abhinava_triad[0] if abhinava_triad else None
        a2 = abhinava_triad[1] if len(abhinava_triad) > 1 else a1

        def src_ref(m_s, p_s=None, a_s=None):
            ref = {"mula": int(m_s["id"])}
            if p_s:
                ref["purana"] = int(p_s["id"])
            if a_s:
                ref["abhinava"] = int(a_s["id"])
            return ref

        # Dimension 1: mula_gatha
        c_gatha = {
            "id": f"srs_ch{cnum:02d}_mula_gatha",
            "chapter": cnum,
            "unitId": ch_unit_ids[0],
            "dimension": "mula_gatha",
            "paliTerm": ch["paliSubhead"],
            "prompt": {
                "pt": f"[Cap. {cnum} · Mūla] Qual é o tema estruturante aberto por este trecho de {ch['paliSubhead']} ({ch['verseRange']})?",
                "en": f"[Ch. {cnum} · Mūla] What structural topic is opened by this passage of {ch['paliSubhead']} ({ch['verseRange']})?",
                "es": f"[Cap. {cnum} · Mūla] ¿Qué tema estructurante abre este pasaje de {ch['paliSubhead']} ({ch['verseRange']})?",
            },
            "answer": {
                lang: f"{ch['focus'][lang]} — {trim_text(str(m1.get(lang) or ''), 260)}"
                for lang in LANGS
            },
            "mulaAnchor": trim_text(str(m1.get("pali") or ""), 240),
            "sourceSegIds": src_ref(m1, p1, a1),
        }
        if p1:
            c_gatha["puranaGloss"] = {lang: trim_text(str(p1.get(lang) or ""), 240) for lang in LANGS}
        if a1:
            c_gatha["abhinavaNote"] = {lang: trim_text(str(a1.get(lang) or ""), 260) for lang in LANGS}
        cards.append(c_gatha)

        # Dimension 2: tetrad_simile
        feat0 = ch["keyFeatures"][0]
        c_tetrad = {
            "id": f"srs_ch{cnum:02d}_tetrad_simile",
            "chapter": cnum,
            "unitId": ch_unit_ids[1],
            "dimension": "tetrad_simile",
            "paliTerm": f"{ch['paliSubhead']} · Lakkhaṇa/Upamā",
            "prompt": {
                "pt": f"[Cap. {cnum} · Tétrade & Símile] Qual definição, distinção de lakkhaṇa ou símile caracteriza o eixo de {ch['title']['pt']}?",
                "en": f"[Ch. {cnum} · Tetrad & Simile] Which definitional distinction, lakkhaṇa, or simile characterizes {ch['title']['en']}?",
                "es": f"[Cap. {cnum} · Tétrada y Símil] ¿Qué distinción definicional, lakkhaṇa o símil caracteriza a {ch['title']['es']}?",
            },
            "answer": {
                lang: f"{feat0[lang]}. {trim_text(str(m2.get(lang) or ''), 240)}"
                for lang in LANGS
            },
            "mulaAnchor": trim_text(str(m2.get("pali") or ""), 220),
            "sourceSegIds": src_ref(m2, p1, a2),
        }
        if a2:
            c_tetrad["abhinavaNote"] = {lang: trim_text(str(a2.get(lang) or ""), 250) for lang in LANGS}
        cards.append(c_tetrad)

        # Dimension 3: numerical_method
        feat1 = ch["keyFeatures"][1] if len(ch["keyFeatures"]) > 1 else feat0
        c_num = {
            "id": f"srs_ch{cnum:02d}_numerical_method",
            "chapter": cnum,
            "unitId": ch_unit_ids[1],
            "dimension": "numerical_method",
            "paliTerm": f"{ch['paliSubhead']} · Naya",
            "prompt": {
                "pt": f"[Cap. {cnum} · Método & Taxonomia] Qual estrutura numérica ou método classificatório organiza {ch['paliSubhead']}?",
                "en": f"[Ch. {cnum} · Method & Taxonomy] Which numerical structure or classificatory method organizes {ch['paliSubhead']}?",
                "es": f"[Cap. {cnum} · Método y Taxonomía] ¿Qué estructura numérica o método clasificatorio organiza {ch['paliSubhead']}?",
            },
            "answer": {
                lang: f"{feat1[lang]} — {ch['focus'][lang]}"
                for lang in LANGS
            },
            "mulaAnchor": trim_text(str(m2.get("pali") or ""), 200),
            "sourceSegIds": src_ref(m2, p1, a2),
        }
        if p1:
            c_num["puranaGloss"] = {lang: trim_text(str(p1.get(lang) or ""), 220) for lang in LANGS}
        cards.append(c_num)

        # Dimension 4: tika_bridge
        p3 = purana_triad[2] if len(purana_triad) > 2 else p1
        a3 = abhinava_triad[2] if len(abhinava_triad) > 2 else a1
        c_bridge = {
            "id": f"srs_ch{cnum:02d}_tika_bridge",
            "chapter": cnum,
            "unitId": ch_unit_ids[2],
            "dimension": "tika_bridge",
            "paliTerm": f"{ch['paliSubhead']} · Ṭīkā",
            "prompt": {
                "pt": f"[Cap. {cnum} · Elo Mūla ↔ Ṭīkā] Como a Purāṇa-ṭīkā e a Abhidhammatthavikāsinī esclarecem o fechamento de {ch['paliSubhead']}?",
                "en": f"[Ch. {cnum} · Mūla ↔ Ṭīkā Bridge] How do the Purāṇa-ṭīkā and Abhidhammatthavikāsinī illuminate the closing of {ch['paliSubhead']}?",
                "es": f"[Cap. {cnum} · Vínculo Mūla ↔ Ṭīkā] ¿Cómo iluminan la Purāṇa-ṭīkā y la Abhidhammatthavikāsinī el cierre de {ch['paliSubhead']}?",
            },
            "answer": {
                lang: trim_text(str((a3 or p3 or m3).get(lang) or ""), 300)
                for lang in LANGS
            },
            "mulaAnchor": trim_text(str(m3.get("pali") or ""), 220),
            "sourceSegIds": src_ref(m3, p3, a3),
        }
        if p3:
            c_bridge["puranaGloss"] = {lang: trim_text(str(p3.get(lang) or ""), 240) for lang in LANGS}
        if a3:
            c_bridge["abhinavaNote"] = {lang: trim_text(str(a3.get(lang) or ""), 260) for lang in LANGS}
        cards.append(c_bridge)

        # Gāthā Forge challenges for this chapter
        gatha_forge.extend(build_gatha_forge_for_chapter(ch, mula_by_id, tika_by_id))

    return units, cards, gatha_forge


def validate_dataset(dataset: dict, mula_by_id: dict[int, dict], tika_by_id: dict[int, dict]) -> None:
    assert dataset["schemaVersion"] == 1
    assert len(dataset["acts"]) == 4
    assert [c["chapter"] for c in dataset["chapters"]] == list(range(1, 25)), "Must have chapters 1..24"

    seen_ids: set[str] = set()
    for collection_name in ("units", "cards"):
        for item in dataset[collection_name]:
            iid = item["id"]
            assert iid not in seen_ids, f"Duplicate ID: {iid}"
            seen_ids.add(iid)

    for mode_name, pool in dataset["games"].items():
        assert len(pool) >= 8, f"Game pool {mode_name} too small: {len(pool)}"
        for ch_item in pool:
            cid = ch_item["id"]
            assert cid not in seen_ids, f"Duplicate game ID: {cid}"
            seen_ids.add(cid)
            mula_sid = ch_item["mulaSegId"]
            assert mula_sid in mula_by_id, f"Invalid mulaSegId {mula_sid} in {cid}"
            if "tikaSegId" in ch_item:
                assert ch_item["tikaSegId"] in tika_by_id, f"Invalid tikaSegId {ch_item['tikaSegId']} in {cid}"

    # Verify every chapter 1..24 has units, all 4 SRS dimensions, and Gāthā Forge
    for ch_num in range(1, 25):
        ch_units = [u for u in dataset["units"] if u["chapter"] == ch_num]
        ch_cards = [c for c in dataset["cards"] if c["chapter"] == ch_num]
        ch_dims = {c["dimension"] for c in ch_cards}
        ch_gf = [g for g in dataset["games"]["gathaForge"] if g["chapter"] == ch_num]
        assert len(ch_units) == 3, f"Ch {ch_num} expected 3 units, got {len(ch_units)}"
        assert ch_dims == {"mula_gatha", "tetrad_simile", "numerical_method", "tika_bridge"}, f"Ch {ch_num} missing dimensions"
        assert len(ch_gf) >= 1, f"Ch {ch_num} missing Gāthā Forge challenges"


def main() -> None:
    mula_by_id, tika_by_id = load_corpus()
    units, cards, gatha_forge = build_units_and_cards(mula_by_id, tika_by_id)

    dataset = {
        "schemaVersion": 1,
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat(),
        "acts": MACRO_ACTS,
        "chapters": CHAPTERS_META,
        "units": units,
        "cards": cards,
        "games": {
            "gathaForge": gatha_forge,
            "ekavidhadiMatrix": EKAVIDHADI_MATRIX_CHALLENGES,
            "codanaArena": CODANA_ARENA_CHALLENGES,
            "lakkhanaUpama": LAKKHANA_UPAMA_CHALLENGES,
        },
    }

    validate_dataset(dataset, mula_by_id, tika_by_id)

    OUTPUT_DATASET.parent.mkdir(parents=True, exist_ok=True)
    if OUTPUT_DATASET.exists():
        # The same content keeps its date, so that a rebuild without changes leaves the file as it was.
        previous = json.loads(OUTPUT_DATASET.read_text(encoding="utf-8"))
        if {**previous, "generatedAt": None} == {**dataset, "generatedAt": None}:
            dataset["generatedAt"] = previous["generatedAt"]
    OUTPUT_DATASET.write_text(json.dumps(dataset, ensure_ascii=False), encoding="utf-8")

    kb = OUTPUT_DATASET.stat().st_size / 1024
    print(
        f"Built Abhidhammāvatāra dataset -> {OUTPUT_DATASET.relative_to(ROOT)} ({kb:.1f} KB)\n"
        f"  Acts: {len(dataset['acts'])} | Chapters: {len(dataset['chapters'])} | "
        f"Units: {len(units)} | SRS Cards: {len(cards)}\n"
        f"  Games: Gāthā Forge={len(gatha_forge)}, Ekavidhādi Matrix={len(EKAVIDHADI_MATRIX_CHALLENGES)}, "
        f"Codanā Arena={len(CODANA_ARENA_CHALLENGES)}, Lakkhaṇa & Upamā={len(LAKKHANA_UPAMA_CHALLENGES)}"
    )


if __name__ == "__main__":
    main()
