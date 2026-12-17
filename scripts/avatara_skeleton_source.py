#!/usr/bin/env python3
"""Source of the Abhidhammāvatāra verse skeleton (chapters 1–4), hand-curated.

Writes data/srs/abhidhammavatara_skeleton.json, read by the reading mode of Verse Quest.

  - NODES: each chapter is a tree. A node has an id, a parent (None for the chapter root), a Pāli label, a
    localized label, and optionally the Synthesis tiles (cetasika ids ct_01..ct_52) that make up that group.
  - VERSES: each verse of chapters 1–4 hangs on exactly one node. A verse may name tiles (highlighted in the
    group) and carry a cue: the arithmetic or structure the verse encodes, written in Pāli terms and numbers
    so it reads the same in every language.

Run after editing:

    python3 scripts/avatara_skeleton_source.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/srs/abhidhammavatara_skeleton.json"


def ct(*nums: int) -> list[str]:
    return [f"ct_{n:02d}" for n in nums]


def ct_range(a: int, b: int) -> list[str]:
    return ct(*range(a, b + 1))


def L(pt: str, en: str, es: str) -> dict[str, str]:
    return {"pt": pt, "en": en, "es": es}


# (id, parent, pali, label, tiles)
NODES = [
    # ── Chapter 1 · Cittaniddesa ──
    ("c1", None, "Cittaniddesa", L("Os 89 cittas", "The 89 cittas", "Los 89 cittas"), None),
    ("c1.para", "c1", "Catudhā paramattha", L("As quatro realidades últimas", "The four ultimate realities", "Las cuatro realidades últimas"), None),
    ("c1.def", "c1", "Citta · kusala · kāma", L("Definições das palavras", "Definitions of the words", "Definiciones de las palabras"), None),
    ("c1.kus", "c1", "Kusala (21)", L("Cittas kusala: 21", "Kusala cittas: 21", "Cittas kusala: 21"), None),
    ("c1.kus.kama", "c1.kus", "Kāmāvacara kusala (8)", L("Kusala da esfera sensorial: 8", "Sense-sphere kusala: 8", "Kusala de la esfera sensorial: 8"), None),
    ("c1.kus.vatthu", "c1.kus.kama", "Dasa puññakiriyavatthu", L("As dez bases de ação meritória", "The ten bases of meritorious action", "Las diez bases de acción meritoria"), None),
    ("c1.aku", "c1", "Akusala (12)", L("Cittas akusala: 12", "Akusala cittas: 12", "Cittas akusala: 12"), None),
    ("c1.vip", "c1", "Vipāka (36)", L("Cittas resultantes: 36", "Resultant cittas: 36", "Cittas resultantes: 36"), None),
    ("c1.vip.maha", "c1.vip", "Mahāvipāka (8)", L("Grandes resultantes da esfera sensorial: 8", "Great sense-sphere resultants: 8", "Grandes resultantes de la esfera sensorial: 8"), None),
    ("c1.vip.mahag", "c1.vip", "Mahaggata vipāka (9)", L("Resultantes sublimes: 9", "Sublime resultants: 9", "Resultantes sublimes: 9"), None),
    ("c1.vip.lok", "c1.vip", "Lokuttara vipāka · phala (4)", L("Frutos supramundanos: 4", "Supramundane fruits: 4", "Frutos supramundanos: 4"), None),
    ("c1.vip.ahetu", "c1.vip", "Ahetuka vipāka (15)", L("Resultantes sem raiz: 15", "Rootless resultants: 15", "Resultantes sin raíz: 15"), None),
    ("c1.kir", "c1", "Kiriya (20)", L("Cittas funcionais: 20", "Functional cittas: 20", "Cittas funcionales: 20"), None),
    ("c1.kir.has", "c1.kir", "Hasituppāda", L("Os cittas do riso", "The cittas of laughter", "Los cittas de la risa"), None),
    ("c1.kir.arahant", "c1.kir", "Khīṇāsava", L("Kusala que se torna funcional no Arahant", "Kusala that becomes functional in the Arahant", "Kusala que se vuelve funcional en el Arahant"), None),
    ("c1.total", "c1", "Ekūnanavuti (89)", L("Total: 89 cittas", "Total: 89 cittas", "Total: 89 cittas"), None),
    ("c1.end", "c1", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 2 · Cetasikaniddesa ──
    ("c2", None, "Cetasikaniddesa", L("Os cetasikas de cada citta", "The cetasikas of each citta", "Los cetasikas de cada citta"), None),
    ("c2.intro", "c2", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c2.count", "c2", "Gaṇanā", L("Quantos cetasikas em cada citta kusala", "How many cetasikas in each kusala citta", "Cuántos cetasikas en cada citta kusala"), None),
    ("c2.yeva", "c2", "Yevāpanaka", L("Os 'também ocorrem' (yevāpanaka)", "The 'whatever else' (yevāpanaka)", "Los 'también ocurren' (yevāpanaka)"), ct(13, 10, 51, 7, 34, 50, 47, 48, 49)),
    ("c2.phassa", "c2", "Phassa paṭhamaṃ", L("Por que o contato vem primeiro", "Why contact comes first", "Por qué el contacto viene primero"), ct(1, 2, 3, 4)),
    ("c2.upek", "c2", "Upekkhāyutta", L("Nos cittas com equanimidade", "In the cittas with equanimity", "En los cittas con ecuanimidad"), None),
    ("c2.aku", "c2", "Akusala", L("Nos cittas akusala", "In the akusala cittas", "En los cittas akusala"), None),
    ("c2.vip", "c2", "Vipāka", L("Nos resultantes: por que só equanimidade", "In resultants: why only equanimity", "En los resultantes: por qué solo ecuanimidad"), None),
    ("c2.end", "c2", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 3 · Cetasikavibhāga ──
    ("c3", None, "Cetasikavibhāga", L("Os 52 cetasikas classificados", "The 52 cetasikas classified", "Los 52 cetasikas clasificados"), ct_range(1, 52)),
    ("c3.total", "c3", "52 · 121", L("52 cetasikas e 121 cittas", "52 cetasikas and 121 cittas", "52 cetasikas y 121 cittas"), None),
    ("c3.ann", "c3", "Aññasamāna (13)", L("Eticamente variáveis: 13", "Ethically variable: 13", "Éticamente variables: 13"), ct_range(1, 13)),
    ("c3.sabba", "c3.ann", "Sabbacittasādhāraṇa (7)", L("Universais: 7", "Universals: 7", "Universales: 7"), ct_range(1, 7)),
    ("c3.pak", "c3.ann", "Pakiṇṇaka (6)", L("Ocasionais: 6", "Occasionals: 6", "Ocasionales: 6"), ct_range(8, 13)),
    ("c3.ved", "c3.ann", "Vedanā", L("Os tipos de sensação, em quantos cittas", "The kinds of feeling, in how many cittas", "Los tipos de sensación, en cuántos cittas"), ct(2, 12)),
    ("c3.sob", "c3", "Sobhana (25)", L("Belos: 25", "Beautiful: 25", "Bellos: 25"), ct_range(28, 52)),
    ("c3.sobs", "c3.sob", "Sobhanasādhāraṇa (19)", L("Belos universais: 19", "Beautiful universals: 19", "Bellos universales: 19"), ct_range(28, 46)),
    ("c3.pann", "c3.sob", "Paññindriya · Appamaññā (1 + 2)", L("Sabedoria e ilimitados: 3", "Wisdom and illimitables: 3", "Sabiduría e ilimitados: 3"), ct(52, 50, 51)),
    ("c3.vir", "c3.sob", "Virati (3)", L("Abstenções: 3", "Abstinences: 3", "Abstenciones: 3"), ct(47, 48, 49)),
    ("c3.aku", "c3", "Akusala (14)", L("Prejudiciais: 14", "Unwholesome: 14", "Perjudiciales: 14"), ct_range(14, 27)),
    ("c3.akuu", "c3.aku", "Akusalasādhāraṇa (4)", L("Comuns a todo akusala: 4", "Common to all akusala: 4", "Comunes a todo akusala: 4"), ct(14, 15, 16, 17)),
    ("c3.akuo", "c3.aku", "Sesā (10)", L("Os outros 10: onde surgem", "The other 10: where they arise", "Los otros 10: dónde surgen"), ct_range(18, 27)),
    ("c3.jh", "c3", "Jhānaṅga", L("Fatores de jhāna", "Jhāna factors", "Factores de jhāna"), None),
    ("c3.ind", "c3", "Indriya", L("Faculdades", "Faculties", "Facultades"), None),
    ("c3.mag", "c3", "Maggaṅga", L("Fatores do caminho", "Path factors", "Factores del camino"), None),
    ("c3.bal", "c3", "Bala", L("Forças", "Powers", "Fuerzas"), None),
    ("c3.end", "c3", "Nigamana", L("Resumo do capítulo", "Chapter summary", "Resumen del capítulo"), None),
    # ── Chapter 4 · Ekavidhādiniddesa ──
    ("c4", None, "Ekavidhādiniddesa", L("O citta contado de 1 a 14 maneiras", "The citta counted in 1 to 14 ways", "El citta contado de 1 a 14 maneras"), None),
    ("c4.intro", "c4", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c4.hetu2", "c4", "Ekavidha · duvidha", L("1 tipo; 2 tipos: sem raiz e com raiz", "1 kind; 2 kinds: rootless and rooted", "1 tipo; 2 tipos: sin raíz y con raíz"), None),
    ("c4.vatthu", "c4", "Tividha · vatthu", L("3 tipos: pela base física", "3 kinds: by physical base", "3 tipos: por la base física"), None),
    ("c4.aramm", "c4", "Tividha · ārammaṇa", L("3 tipos: pelo número de objetos", "3 kinds: by number of objects", "3 tipos: por el número de objetos"), None),
    ("c4.hetu4", "c4", "Catubbidha · hetu", L("4 tipos: pelas raízes", "4 kinds: by roots", "4 tipos: por las raíces"), None),
    ("c4.rupa", "c4", "Catubbidha · rūpajanaka", L("4 tipos: por produzir matéria, postura e intimação", "4 kinds: by producing matter, posture and intimation", "4 tipos: por producir materia, postura e intimación"), None),
    ("c4.thana", "c4", "Pañcavidha · ṭhāna", L("5 tipos: pelo número de lugares (funções)", "5 kinds: by number of places (functions)", "5 tipos: por el número de lugares (funciones)"), None),
    ("c4.678", "c4", "Chabbidha · sattavidha · aṭṭhavidha", L("6, 7 e 8 tipos", "6, 7 and 8 kinds", "6, 7 y 8 tipos"), None),
    ("c4.912", "c4", "Navavidha … dvādasavidha", L("9 a 12 tipos", "9 to 12 kinds", "9 a 12 tipos"), None),
    ("c4.kicca", "c4", "Cuddasavidha · kicca", L("14 tipos: pelas funções", "14 kinds: by functions", "14 tipos: por las funciones"), None),
    ("c4.end", "c4", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
]

# verse -> (node, tiles named in the verse, cue)
VERSES: dict[int, tuple[str, list[str] | None, str | None]] = {}


def put(node: str, verses, tiles: list[str] | None = None, cue: str | None = None) -> None:
    for n in verses:
        VERSES[n] = (node, tiles, cue)


# Chapter 1
put("c1.para", [8], cue="citta + cetasika + rūpa + nibbāna = 4")
put("c1.def", range(9, 20))
put("c1.kus.kama", [20])
put("c1.kus.vatthu", range(21, 27))
put("c1.kus.vatthu", [22], cue="10 → 3: dāna · sīla · bhāvanā")
put("c1.kus.vatthu", [23], cue="10 → 3: dāna · sīla · bhāvanā")
put("c1.kus.kama", [27], cue="17 280 = 17 000 + 200 + 80")
put("c1.kus", [28], cue="8 + 5 + 4 + 4 = 21")
put("c1.kus", [29])
put("c1.aku", [30], cue="8 lobha + 2 dosa + 2 moha = 12")
put("c1.aku", [31])
put("c1.vip.maha", range(32, 44))
put("c1.vip.maha", [34], cue="paṭisandhi · bhavaṅga · tadārammaṇa · cuti = 4")
put("c1.vip.mahag", range(44, 50))
put("c1.vip.lok", range(50, 54))
put("c1.vip.lok", [50], cue="suññata · animitta · appaṇihita = 3")
put("c1.vip.ahetu", [54])
put("c1.vip", [55], cue="(8 + 15) + 5 + 4 + 4 = 36")
put("c1.kir.has", [56], cue="4 kusala + 4 akusala + 5 kiriya = 13")
put("c1.kir.has", [57], cue="puthujjana 8 · sekha 6 · asekha 5")
put("c1.kir.arahant", [58, 59])
put("c1.kir", [60], cue="11 + 5 + 4 = 20")
put("c1.kir", [61, 62])
put("c1.total", [63], cue="21 + 12 + 36 + 20 = 89")
put("c1.total", [64], cue="ekūnanavuti = 90 − 1 = 89")
put("c1.end", [65, 66])

# Chapter 2
put("c2.intro", [67])
put("c2.count", [68], cue="33 + 1 (karuṇā / muditā) = 34")
put("c2.yeva", [69, 71, 72])
put("c2.yeva", [70], tiles=ct(33, 34), cue="mettā ⊂ adosa · upekkhā ⊂ tatramajjhattatā")
put("c2.yeva", [73], tiles=ct(13, 10, 51, 7, 34, 50, 47, 48, 49))
put("c2.phassa", [74, 76, 77, 78, 79, 80], tiles=ct(1))
put("c2.phassa", [75], tiles=ct(1, 2, 3, 4), cue="phassa → vedanā → saññā → cetanā")
put("c2.upek", [81], tiles=ct(12, 50, 51))
put("c2.aku", [82])
put("c2.count", [83])
put("c2.vip", [84, 85, 86])
put("c2.end", [87, 88])

# Chapter 3
put("c3.total", [89], cue="52")
put("c3.total", [90], cue="54 + 15 + 12 + 40 = 121")
put("c3.total", [91], cue="ekavīsasata = 100 + 21 = 121")
put("c3.total", [92])
put("c3.sabba", [93], tiles=ct(5, 7, 6, 1, 2, 3, 4), cue="ekaggatā + manasikāra + jīvita + phassapañcaka (5) = 8")
put("c3.sabba", [94], tiles=ct_range(1, 7), cue="7")
put("c3.pak", [95], tiles=ct(8, 9), cue="vitakka 55 · vicāra 55 + 11 = 66")
put("c3.ved", [96], tiles=ct(12, 2), cue="pīti 51 · sukha 63 · upekkhā 55 · dukkha 3")
put("c3.ved", [97], tiles=ct(2), cue="somanassa 62 · dukkha 1 · sukha 1")
put("c3.pak", [98], tiles=ct(11, 5), cue="vīriya 105 = 121 − 16 · samādhindriya 104 = 105 − 1")
put("c3.pak", [99], tiles=ct(13), cue="chanda 101 = 121 − 18 ahetuka − 2 momūha")
put("c3.pak", [100], tiles=ct(10, 27), cue="adhimokkha 110 = 121 − 10 viññāṇa − 1 vicikicchā")
put("c3.sobs", [101], tiles=ct_range(28, 46), cue="7 + 6 × 2 = 19")
put("c3.sobs", [102], cue="91 = 121 − 18 ahetuka − 12 akusala")
put("c3.pann", [103], tiles=ct(52, 50, 51), cue="paññā 79 = 80 − 1 · karuṇā, muditā 28")
put("c3.vir", [104], tiles=ct(47, 48, 49), cue="8 + 40 = 48")
put("c3.sob", [105], tiles=ct_range(28, 46) + ct(50, 51))
put("c3.sob", [106], tiles=ct(47, 48, 49), cue="19 + 3 + 2 + 1 = 25")
put("c3.akuu", [107], tiles=ct(15, 16, 14, 17), cue="4 → 12 akusala")
put("c3.aku", [108], tiles=ct(18, 21, 14, 20, 19, 27, 26, 17, 24, 25, 23))
put("c3.aku", [109], tiles=ct(15, 16, 22), cue="11 + 3 = 14 (+ domanassa)")
put("c3.akuo", [110], tiles=ct(18, 19, 20, 21), cue="lobha 8 · diṭṭhi 4 · māna 4 · dosa 2")
put("c3.akuo", [111], tiles=ct(22, 23, 24, 27, 25, 26), cue="issā · macchariya · kukkucca 2 · vicikicchā 1 · thīna-middha 5")
put("c3.ann", [112], tiles=ct(1, 2, 3, 4, 6, 8, 9, 12, 11, 5))
put("c3.ann", [113], tiles=ct(13, 10, 7), cue="13 + mano = 14")
put("c3.jh", [114], cue="5 aṅga 29 · 4 aṅga 37")
put("c3.jh", [115], cue="3 aṅga 11 · 2 aṅga 34")
put("c3.jh", [116])
put("c3.ind", [117], cue="3 → 16 · 4 → 1 · 5 → 13")
put("c3.ind", [118], cue="7 → 12 · 8 → 40 − 1 = 39")
put("c3.ind", [119], cue="9 → 40")
put("c3.mag", [120], cue="18 ahetuka: 0 maggaṅga")
put("c3.mag", [121], cue="2 → 1 · 3 → 7 · 4 → 40")
put("c3.mag", [122], cue="5 → 15 · 7 → 32")
put("c3.mag", [123], cue="8 → 8")
put("c3.bal", [124], cue="2 → 2 · 3 → 1 · 4 → 11 · 6 → 12")
put("c3.bal", [125], cue="7 → 79 · 0 → 16")
put("c3.end", [126])

# Chapter 4
put("c4.intro", [127])
put("c4.hetu2", [128], cue="1 · 2 = ahetuka + sahetuka")
put("c4.hetu2", [129], cue="10 + 5 + 3 = 18 ahetuka")
put("c4.hetu2", [130], cue="18 + 71 = 89")
put("c4.vatthu", [131, 132])
put("c4.vatthu", [133], cue="43 savatthuka")
put("c4.vatthu", [134], cue="43 + 4 + 42 = 89")
put("c4.aramm", [135, 136])
put("c4.aramm", [137], cue="43 ekārammaṇa · 3 pañcārammaṇa")
put("c4.aramm", [138], cue="43 + 3 + 43 = 89 · kusala / akusala / abyākata")
put("c4.hetu4", [139], cue="ahetu · ekahetu · dvihetu · tihetu = 4")
put("c4.hetu4", [140], cue="18 ahetuka · 2 ekahetuka")
put("c4.hetu4", [141], cue="12 + 10 = 22 dvihetuka")
put("c4.hetu4", [142], cue="18 + 2 + 22 + 47 = 89")
put("c4.rupa", [143])
put("c4.rupa", [144])
put("c4.rupa", [145], cue="12 + 8 + 10 + 2 = 32")
put("c4.rupa", [146], cue="18 + 8 = 26")
put("c4.rupa", [147])
put("c4.rupa", [148], cue="(23 − 10) + 5 + 1 = 19")
put("c4.rupa", [149])
put("c4.rupa", [150], cue="10 + 4 + 1 + 1 = 16")
put("c4.thana", [151], cue="1 · 2 · 3 · 4 · 5 ṭhāna")
put("c4.thana", [152, 153, 154])
put("c4.thana", [155], cue="68 ekaṭṭhānika")
put("c4.thana", [156, 157, 158], cue="2 dviṭṭhānika")
put("c4.thana", [159], cue="9 tiṭṭhānika")
put("c4.thana", [160, 161], cue="8 catuṭṭhānika")
put("c4.thana", [162, 163], cue="2 pañcaṭṭhānika")
put("c4.thana", [164], cue="68 + 2 + 9 + 8 + 2 = 89")
put("c4.thana", [165], cue="bhavaṅga · āvajjana · dassana · sampaṭicchana · santīraṇa · voṭṭhabbana · javana = 7")
put("c4.678", range(166, 172))
put("c4.678", [167], cue="6 + 1 + 1 = 8")
put("c4.912", range(172, 177))
put("c4.912", [172], cue="7 − 1 + 3 = 9")
put("c4.912", [174], cue="9 + 1 = 10")
put("c4.kicca", [177, 178, 179], cue="14 kicca")
put("c4.end", [180, 181])


def main() -> int:
    ids = {n[0] for n in NODES}
    for nid, parent, *_ in NODES:
        assert parent is None or parent in ids, (nid, parent)
    for n, (node, _, _) in VERSES.items():
        assert node in ids, (n, node)
    payload = {
        "schemaVersion": 1,
        "work": "abhidhammavatara",
        "status": "chapters 1-4 hand-curated",
        "nodes": [
            {k: v for k, v in {"id": i, "parent": p, "pali": pali, "label": label, "tiles": tiles}.items() if v is not None or k == "parent"}
            for i, p, pali, label, tiles in NODES
        ],
        "verses": [
            {k: v for k, v in {"n": n, "node": node, "tiles": tiles, "cue": cue}.items() if v is not None}
            for n, (node, tiles, cue) in sorted(VERSES.items())
        ],
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(NODES)} nodes, {len(VERSES)} verses")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
