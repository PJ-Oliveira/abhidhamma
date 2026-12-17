#!/usr/bin/env python3
"""Source of the Abhidhammāvatāra verse skeleton (chapters 1–24), hand-curated.

Writes data/srs/abhidhammavatara_skeleton.json, read by the reading mode of Verse Quest.

  - NODES: each chapter is a tree. A node has an id, a parent (None for the chapter root), a Pāli label, a
    localized label, and optionally the Synthesis tiles (cetasika ids ct_01..ct_52) that make up that group.
  - VERSES: each verse of chapters 1–24 hangs on exactly one node. A verse may name tiles (highlighted in the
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


def rp(*nums: int) -> list[str]:
    return [f"rp_{n:02d}" for n in nums]


SENSE_OBJECTS = rp(10, 11, 12, 13, 1, 3, 4)

NODES += [
    # ── Chapter 5 · Bhūmipuggalacittuppattiniddesa ──
    ("c5", None, "Bhūmipuggalacittuppatti", L("Os cittas por plano e por pessoa", "The cittas by plane and by person", "Los cittas por plano y por persona"), None),
    ("c5.intro", "c5", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c5.bhumi", "c5", "Gati · bhava · bhūmi", L("Destinos, existências e os 30 planos", "Destinies, existences and the 30 planes", "Destinos, existencias y los 30 planos"), None),
    ("c5.puggala", "c5", "Paṭisandhi · puggala", L("Renascimentos e os 11 tipos de pessoa", "Rebirths and the 11 kinds of person", "Renacimientos y los 11 tipos de persona"), None),
    ("c5.bh", "c5", "Bhūmivasena", L("Por plano", "By plane", "Por plano"), None),
    ("c5.bh.count", "c5.bh", "Kati bhūmīsu", L("Em quantos planos surge cada citta", "In how many planes each citta arises", "En cuántos planos surge cada citta"), None),
    ("c5.bh.where", "c5.bh", "Katthi kati", L("Quais cittas em cada tipo de plano", "Which cittas in each kind of plane", "Qué cittas en cada tipo de plano"), None),
    ("c5.pg", "c5", "Puggalavasena", L("Por pessoa", "By person", "Por persona"), None),
    ("c5.pg.kama", "c5.pg", "Kāmabhūmi", L("Pessoas na esfera sensorial", "Persons in the sense sphere", "Personas en la esfera sensorial"), None),
    ("c5.pg.jh1", "c5.pg", "Paṭhamajjhānabhūmi", L("Planos do primeiro jhāna", "Planes of the first jhāna", "Planos del primer jhāna"), None),
    ("c5.pg.jh2", "c5.pg", "Dutiyajjhānabhūmi", L("Planos do segundo jhāna", "Planes of the second jhāna", "Planos del segundo jhāna"), None),
    ("c5.pg.jh3", "c5.pg", "Parittasubhādi · Vehapphala · Suddhāvāsa", L("Planos superiores da matéria sutil", "Higher fine-material planes", "Planos superiores de la materia sutil"), None),
    ("c5.pg.aru", "c5.pg", "Arūpabhūmi", L("Pessoas nos quatro planos imateriais", "Persons in the four immaterial planes", "Personas en los cuatro planos inmateriales"), None),
    ("c5.aru", "c5", "Arūpabhūmi · citta", L("Quais cittas em cada plano imaterial", "Which cittas in each immaterial plane", "Qué cittas en cada plano inmaterial"), None),
    ("c5.kind", "c5", "Cittavasena", L("Por tipo de citta: quem tem o quê", "By kind of citta: who has which", "Por tipo de citta: quién tiene qué"), None),
    ("c5.end", "c5", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 6 · Ārammaṇavibhāganiddesa ──
    ("c6", None, "Ārammaṇavibhāga", L("O objeto de cada citta", "The object of each citta", "El objeto de cada citta"), None),
    ("c6.intro", "c6", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c6.six", "c6", "Chaḷārammaṇa", L("Os seis objetos", "The six objects", "Los seis objetos"), SENSE_OBJECTS),
    ("c6.vada", "c6", "Paravāda", L("Objetos sutis não viram objeto mental", "Subtle objects do not become mental objects", "Los objetos sutiles no se vuelven objeto mental"), None),
    ("c6.tika", "c6", "Paritta · mahaggata · appamāṇa", L("Objeto limitado, sublime ou imensurável", "Limited, sublime or measureless object", "Objeto limitado, sublime o inconmensurable"), None),
    ("c6.time", "c6", "Atīta · anāgata · paccuppanna", L("Objeto passado, futuro ou presente", "Past, future or present object", "Objeto pasado, futuro o presente"), None),
    ("c6.all", "c6", "Sabbārammaṇa", L("Quem pode conhecer tudo, até o caminho e o fruto", "Who can know everything, even path and fruit", "Quién puede conocer todo, incluso camino y fruto"), None),
    ("c6.which", "c6", "Ārammaṇapaccaya", L("Qual citta é objeto de qual", "Which citta is the object of which", "Qué citta es objeto de cuál"), None),
    ("c6.kama", "c6", "Kāmāvacarārammaṇa", L("Objetos dos cittas sensoriais e sublimes", "Objects of sense-sphere and sublime cittas", "Objetos de los cittas sensoriales y sublimes"), None),
    ("c6.aru", "c6", "Arūpārammaṇa", L("Os imateriais como objeto uns dos outros", "The immaterial ones as each other's object", "Los inmateriales como objeto unos de otros"), None),
    ("c6.end", "c6", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 7 · Vipākacittappavattiniddesa ──
    ("c7", None, "Vipākuppatti", L("Como o kamma produz os resultantes", "How kamma produces the resultants", "Cómo el kamma produce los resultantes"), None),
    ("c7.intro", "c7", "Uddesa", L("29 kammas e 32 resultantes", "29 kammas and 32 resultants", "29 kammas y 32 resultantes"), None),
    ("c7.rules", "c7", "Niyama", L("Regras gerais: qual kamma dá qual fruto", "General rules: which kamma gives which fruit", "Reglas generales: qué kamma da qué fruto"), None),
    ("c7.ti", "c7", "Tihetuka → tihetuka", L("Kamma de 3 raízes, renascimento de 3 raízes", "3-root kamma, 3-root rebirth", "Kamma de 3 raíces, renacimiento de 3 raíces"), None),
    ("c7.dvi", "c7", "Dvihetuka → dvihetuka", L("Kamma de 2 raízes, renascimento de 2 raízes", "2-root kamma, 2-root rebirth", "Kamma de 2 raíces, renacimiento de 2 raíces"), None),
    ("c7.ahetu", "c7", "Dvihetuka → ahetuka", L("Kamma de 2 raízes, renascimento sem raiz", "2-root kamma, rootless rebirth", "Kamma de 2 raíces, renacimiento sin raíz"), None),
    ("c7.tad", "c7", "Tadārammaṇa", L("Regras do registro (tadārammaṇa)", "Rules of registering (tadārammaṇa)", "Reglas del registro (tadārammaṇa)"), None),
    ("c7.niyama", "c7", "Pañca niyāmā", L("As cinco ordens", "The five orders", "Los cinco órdenes"), None),
    ("c7.end", "c7", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 8 · Pakiṇṇakaniddesa ──
    ("c8", None, "Pakiṇṇaka", L("Temas diversos", "Miscellaneous topics", "Temas diversos"), None),
    ("c8.intro", "c8", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c8.makkata", "c8", "Makkaṭaka-upamā", L("O símile da aranha", "The simile of the spider", "El símil de la araña"), None),
    ("c8.dvara", "c8", "Dvidvāra", L("Duas portas no mesmo instante: o símile do pássaro", "Two doors at one instant: the bird simile", "Dos puertas en el mismo instante: el símil del pájaro"), None),
    ("c8.paccaya", "c8", "Catupaccaya", L("As quatro condições de cada consciência", "The four conditions of each consciousness", "Las cuatro condiciones de cada conciencia"), rp(5, 6, 7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 19, 16) + ct(7)),
    ("c8.pati", "c8", "Paṭisandhārammaṇa", L("O objeto do renascimento", "The object of rebirth", "El objeto del renacimiento"), None),
    ("c8.tad", "c8", "Tadārammaṇa", L("Quando há e quando não há registro", "When there is and is not registering", "Cuándo hay y cuándo no hay registro"), None),
    ("c8.aku", "c8", "Akusalavipāka", L("Os resultantes do akusala", "The resultants of akusala", "Los resultantes del akusala"), None),
    ("c8.kir", "c8", "Kiriya", L("Funcionais: ação sem fruto", "Functional: action without fruit", "Funcionales: acción sin fruto"), None),
    ("c8.hetu", "c8", "Paccaya · hetu", L("Condição e raiz (hetu)", "Condition and root (hetu)", "Condición y raíz (hetu)"), ct(18, 21, 14, 32, 33, 52)),
    ("c8.adhi", "c8", "Adhipati", L("Os quatro predominantes", "The four predominants", "Los cuatro predominantes"), ct(13, 11, 52)),
    ("c8.end", "c8", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
]

# Chapter 5
put("c5.intro", [182, 189])
put("c5.bhumi", [183], cue="5 gati · 3 bhava")
put("c5.bhumi", [184], cue="30 bhūmi")
put("c5.puggala", [185], cue="19 paṭisandhicitta")
put("c5.puggala", [186], cue="19 sacittaka + 1 acittaka")
put("c5.puggala", [187], cue="19 + 1 = 20")
put("c5.puggala", [188], cue="3 puthujjana + 8 ariya = 11")
put("c5.bh.count", [190], cue="14 → 30 bhūmi")
put("c5.bh.count", [191], cue="20 kāma · 5 rūpa · 4 arūpa")
put("c5.bh.count", [192], cue="20 + 5 + 4 + 18 + 42 = 89")
put("c5.bh.count", [193], cue="13 → 30 − 4 = 26")
put("c5.bh.count", [194], cue="6 → 30 − 4 = 26")
put("c5.bh.count", [195], cue="5 → 30 − 5 = 25")
put("c5.bh.count", [196], cue="2 → 30 − 1 − 4 = 25")
put("c5.bh.count", [197], cue="2 → 30 − 2 − 4 = 24")
put("c5.bh.count", [198], cue="2 → 30 − 4 − 3 = 23")
put("c5.bh.count", [199], cue="11 → 30 − 8 = 22")
put("c5.bh.count", [200], cue="4 → 30 − 9 = 21")
put("c5.bh.count", [201], cue="1 → 30 − 5 − 4 − 4 = 17")
put("c5.bh.count", [202], cue="12 → 30 − 19 = 11")
put("c5.bh.count", [203], cue="8 → 6 deva + 1 manussa = 7")
put("c5.bh.count", [204], cue="1 → 6 · 4 → 3")
put("c5.bh.count", [205], cue="14 + 13 + 6 + 5 + 2 + 2 + 2 + 11 + 4 + 1 + 12 + 8 + 1 + 4 + 4 = 89")
put("c5.bh.where", [206], cue="37 → apāya")
put("c5.bh.where", [207], cue="37 + 52 = 89")
put("c5.bh.where", [208], cue="89 − 9 = 80")
put("c5.bh.where", [209, 210])
put("c5.bh.where", [211], cue="4 + 1 + 4 = 9")
put("c5.bh.where", [212], cue="51")
put("c5.bh.where", [213], cue="43 ✕ arūpa")
put("c5.bh.where", [214])
put("c5.pg.kama", [215], cue="37")
put("c5.pg.kama", [216], cue="37 + 52 = 89")
put("c5.pg.kama", [217], cue="37 + 4 = 41")
put("c5.pg.kama", [218])
put("c5.pg.kama", [219], cue="27 + 8 + 4 + 9 = 48 · 41 + 48 = 89")
put("c5.pg.kama", [220, 221], cue="41 + 4 + 9 = 54")
put("c5.pg.kama", [222], cue="54 + 35 = 89")
put("c5.pg.kama", [223], cue="50 + 39 = 89")
put("c5.pg.kama", [224, 225])
put("c5.pg.kama", [226], cue="44")
put("c5.pg.kama", [227], cue="4 magga · 1 citta")
put("c5.pg.jh1", [228, 229, 230])
put("c5.pg.jh1", [231], cue="35 + 54 = 89")
put("c5.pg.jh1", [232], cue="35 − 5 + 1 = 31")
put("c5.pg.jh1", [233, 234], cue="31")
put("c5.pg.jh1", [235])
put("c5.pg.jh1", [236], cue="2 + 1 + 2 + 20 + 1 + 1 = 27")
put("c5.pg.jh2", [237], cue="36")
put("c5.pg.jh2", [238], cue="36 − 5 + 1 = 32")
put("c5.pg.jh2", [239, 240], cue="32")
put("c5.pg.jh2", [241], cue="28")
put("c5.pg.jh3", [242], cue="35")
put("c5.pg.jh3", [243], cue="31")
put("c5.pg.jh3", [244], cue="27")
put("c5.pg.jh3", [245], cue="31")
put("c5.pg.jh3", [246], cue="27")
put("c5.pg.aru", [247], cue="24")
put("c5.pg.aru", [248], cue="24 − 5 + 1 = 20")
put("c5.pg.aru", [249], cue="20")
put("c5.pg.aru", [250], cue="15 · 23")
put("c5.pg.aru", [251], cue="23 · 19")
put("c5.pg.aru", [252], cue="12 + 1 + 1 = 14")
put("c5.pg.aru", [253], cue="22")
put("c5.pg.aru", [254, 255], cue="18")
put("c5.pg.aru", [256], cue="13")
put("c5.pg.aru", [257], cue="21")
put("c5.pg.aru", [258, 259], cue="17")
put("c5.pg.aru", [260], cue="12")
put("c5.aru", [261, 262, 263, 264])
put("c5.aru", [265], cue="3 + 8 + 10 + 4 + 4 + 1 + 9 + 4 = 43")
put("c5.aru", [266])
put("c5.aru", [267], cue="43 + 46 = 89")
put("c5.aru", [268])
put("c5.aru", [269], cue="40")
put("c5.aru", [270])
put("c5.aru", [271], cue="1 + 8 + 4 = 13")
put("c5.aru", [272], cue="13 · 12")
put("c5.aru", [273], cue="11 · 10")
put("c5.aru", [274], cue="19")
put("c5.kind", [275])
put("c5.kind", [276], cue="4 + 9 = 13")
put("c5.kind", [277], cue="4")
put("c5.kind", [278])
put("c5.kind", [279], cue="10 + 3 + 3 + 1 = 17")
put("c5.kind", [280], cue="9")
put("c5.kind", [281])
put("c5.kind", [282], cue="8 + 4 + 1 = 13")
put("c5.kind", [283], cue="2")
put("c5.kind", [284], cue="4 + 1 = 5")
put("c5.kind", [285], cue="1")
put("c5.end", range(286, 291))

# Chapter 6
put("c6.intro", [291])
put("c6.six", [292], tiles=SENSE_OBJECTS, cue="rūpa · sadda · gandha · rasa · phoṭṭhabba · dhamma = 6")
put("c6.six", [293], tiles=rp(10))
put("c6.six", [294], tiles=rp(11), cue="cittaja + utuja = 2")
put("c6.six", [295], tiles=rp(11))
put("c6.six", [296], tiles=rp(12))
put("c6.six", [297], tiles=rp(13))
put("c6.six", [298], tiles=rp(1, 3, 4), cue="pathavī · tejo · vāyo = 3")
put("c6.six", [299])
put("c6.six", [300], cue="kāma 6 · rūpa 3 · arūpa 1")
put("c6.vada", range(301, 306))
put("c6.tika", [306])
put("c6.tika", [307], cue="23 + 2 = 25")
put("c6.tika", [308])
put("c6.tika", [309], cue="10 + 3 = 13")
put("c6.tika", [310])
put("c6.tika", [311], cue="13 kāma · 4 rūpa · 0 arūpa")
put("c6.tika", [312], cue="8 + 3 = 11")
put("c6.tika", [313])
put("c6.tika", [314], cue="2 × 3 = 6")
put("c6.tika", [315], cue="8 → Nibbāna")
put("c6.tika", [316])
put("c6.tika", [317], cue="4 + 4 + 12 = 20")
put("c6.tika", [318])
put("c6.tika", [319], cue="4 + 4 + 2 + 1 = 11")
put("c6.tika", [320])
put("c6.time", [321], cue="2 × 3 = 6")
put("c6.time", [322], cue="10 + 3 = 13")
put("c6.time", [323], cue="8 + 3 + 1 = 12")
put("c6.time", [324, 325, 326])
put("c6.all", [327], cue="5 + 1 = 6")
put("c6.all", [328])
put("c6.all", [329])
put("c6.all", [330], cue="4 + 4 + 2 + 1 = 11")
put("c6.all", [331])
put("c6.all", [332], cue="6")
put("c6.all", [333], cue="4 + 1 + 1 = 6")
put("c6.all", [334], cue="4 + 1 = 5")
put("c6.all", range(335, 339))
put("c6.which", [339, 340])
put("c6.which", [341], cue="kāmakusala → 6")
put("c6.which", [342], cue="rūpakusala → 5")
put("c6.which", [343])
put("c6.which", [344], cue="arūpakusala → 8")
put("c6.which", [345])
put("c6.which", [346], cue="lokuttarakusala → 4")
put("c6.which", [347], cue="akusala → 6")
put("c6.which", [348])
put("c6.which", [349], cue="kāmavipāka → 6")
put("c6.which", [350])
put("c6.which", [351], cue="rūpavipāka → 5")
put("c6.which", [352])
put("c6.which", [353])
put("c6.which", [354], cue="kāmakiriya → 6")
put("c6.which", [355], cue="rūpakiriya → 5")
put("c6.which", [356], cue="arūpakiriya → 5 + 1 = 6")
put("c6.which", [357], tiles=rp(10))
put("c6.which", [358], cue="rūpa → 6")
put("c6.which", [359])
put("c6.which", [360], cue="Nibbāna → 6")
put("c6.which", [361])
put("c6.which", [362], cue="paññatti → 9")
put("c6.kama", [363], cue="2 × 5 = 10 · 3 pañcārammaṇa")
put("c6.kama", [364], cue="10 + 3 + 41 = 54")
put("c6.kama", [365])
put("c6.aru", range(366, 375))
put("c6.aru", [370], cue="puthujjana, sekha: 2")
put("c6.aru", [371, 372], cue="khīṇāsava: 3")
put("c6.end", [375])

# Chapter 7
put("c7.intro", [376])
put("c7.intro", [377], cue="29 kamma · 32 vipāka · 3 dvāra · 6 dvāra")
put("c7.rules", [378, 379])
put("c7.rules", [380], cue="tihetuka → 3 · 2 · 0 hetu")
put("c7.rules", [381], cue="dvihetuka → 2 · 0 hetu")
put("c7.rules", [382], cue="tihetuka → paṭisandhi 3 · 2")
put("c7.rules", [383], cue="dvihetuka → paṭisandhi 2 · 0")
put("c7.rules", [384])
put("c7.rules", [385], cue="1 cetanā → 16 vipāka")
put("c7.rules", [386])
put("c7.ti", range(387, 392))
put("c7.ti", [392], cue="4")
put("c7.ti", [393, 394, 395])
put("c7.ti", [396], cue="5 + 1 = 6")
put("c7.ti", [397])
put("c7.ti", [398], cue="6 + 1 = 7")
put("c7.ti", range(399, 403))
put("c7.ti", [403], cue="7 + 5 = 12")
put("c7.ti", [404], cue="12 × 5 = 60")
put("c7.ti", [405], cue="60")
put("c7.ti", [406], cue="12 + 4 = 16")
put("c7.ti", range(407, 411))
put("c7.ti", [411], cue="16")
put("c7.ti", [412])
put("c7.ti", [413, 414], cue="1 kamma → 1 paṭisandhi · bahū vipāka")
put("c7.dvi", range(415, 424))
put("c7.dvi", [424], cue="2 + 1 + 1 + 4 = 8")
put("c7.dvi", [425], cue="8 × 5 = 40")
put("c7.dvi", [426], cue="8 + 4 = 12")
put("c7.dvi", [427], cue="12")
put("c7.dvi", [428, 429])
put("c7.ahetu", range(430, 438))
put("c7.ahetu", [438], cue="3")
put("c7.ahetu", [439])
put("c7.ahetu", [440], cue="3 + 1 = 4")
put("c7.ahetu", [441], cue="4 × 5 = 20")
put("c7.ahetu", [442], cue="4 + 4 = 8")
put("c7.ahetu", [445, 446, 447])
put("c7.ahetu", [448], cue="5 + 2 + 1 = 8")
put("c7.tad", [443, 444])
put("c7.tad", range(449, 456))
put("c7.tad", [456], cue="5")
put("c7.tad", [457], cue="6")
put("c7.tad", range(458, 468))
put("c7.niyama", [468], cue="utu · bīja · kamma · dhamma · citta = 5")
put("c7.niyama", range(469, 474))
put("c7.end", [474])

# Chapter 8
put("c8.intro", [475])
put("c8.makkata", range(476, 488))
put("c8.makkata", [480], cue="5 pasāda = 5 tantu · citta = makkaṭaka")
put("c8.dvara", range(488, 498))
put("c8.dvara", [495], cue="āvajjana · dassana · sampaṭicchana · santīraṇa · voṭṭhabbana · javana")
put("c8.paccaya", [498], tiles=rp(5, 10) + ct(7))
put("c8.paccaya", [499], cue="cakkhu + rūpa + āloka + manasikāra = 4")
put("c8.paccaya", [500], tiles=rp(6, 11, 19) + ct(7))
put("c8.paccaya", [501], cue="sota + sadda + ākāsa + manasikāra = 4")
put("c8.paccaya", [502], tiles=rp(7, 12, 4) + ct(7))
put("c8.paccaya", [503], cue="ghāna + gandha + vāyo + manasikāra = 4")
put("c8.paccaya", [504], tiles=rp(8, 13, 2) + ct(7))
put("c8.paccaya", [505], cue="jivhā + rasa + āpo + manasikāra = 4")
put("c8.paccaya", [506], tiles=rp(9, 1, 3, 4) + ct(7))
put("c8.paccaya", [507], cue="kāya + phoṭṭhabba + pathavī + manasikāra = 4")
put("c8.paccaya", [508], tiles=rp(16) + ct(7))
put("c8.paccaya", [509], cue="mano + dhamma + vatthu + manasikāra = 4")
put("c8.paccaya", [510, 511])
put("c8.pati", [512], cue="10 + 5 + 4 = 19")
put("c8.pati", [513], cue="kamma · kammanimitta · gatinimitta = 3")
put("c8.pati", [514])
put("c8.tad", [515], cue="8 + 3 = 11")
put("c8.tad", [516], cue="10 + 1 = 11")
put("c8.tad", range(517, 535))
put("c8.aku", [535], cue="12 akusala → 77 · 84")
put("c8.aku", [536], cue="12 − 1 = 11")
put("c8.kir", [537, 538])
put("c8.hetu", range(539, 542))
put("c8.hetu", [542], tiles=ct(18, 21, 14, 32, 33, 52), cue="3 + 3 = 6 hetu · 9 jāti")
put("c8.hetu", range(543, 556))
put("c8.adhi", [556], tiles=ct(13, 11, 52), cue="chanda · citta · vīriya · vīmaṃsā = 4")
put("c8.adhi", [557, 558])
put("c8.end", [559])


NODES += [
    # ── Chapter 9 · Vipākacittappavatti · paṭisandhi ──
    ("c9", None, "Saṅkhārapaccaya · paṭisandhi", L("Formações, resultantes e renascimento", "Formations, resultants and rebirth", "Formaciones, resultantes y renacimiento"), None),
    ("c9.intro", "c9", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c9.places", "c9", "Bhava · yoni · gati · ṭhiti · āvāsa", L("Existências, gerações, destinos, estações e moradas", "Existences, generations, destinies, stations and abodes", "Existencias, generaciones, destinos, estaciones y moradas"), None),
    ("c9.punna", "c9", "Puññābhisaṅkhāra", L("Formação meritória: para quais resultantes", "Meritorious formation: for which resultants", "Formación meritoria: para qué resultantes"), None),
    ("c9.apunna", "c9", "Apuññābhisaṅkhāra", L("Formação demeritória: para quais resultantes", "Demeritorious formation: for which resultants", "Formación demeritoria: para qué resultantes"), None),
    ("c9.anenja", "c9", "Āneñjābhisaṅkhāra", L("Formação imperturbável", "Imperturbable formation", "Formación imperturbable"), None),
    ("c9.yoni", "c9", "Yoniādi", L("O mesmo pelas gerações, destinos e moradas", "The same by generations, destinies and abodes", "Lo mismo por generaciones, destinos y moradas"), None),
    ("c9.sankanti", "c9", "Asaṅkanti", L("Sem transmigração: como ocorre o renascimento", "No transmigration: how rebirth happens", "Sin transmigración: cómo ocurre el renacimiento"), None),
    ("c9.ekatta", "c9", "Na ekattaṃ na nānattaṃ", L("Nem identidade nem diferença", "Neither identity nor difference", "Ni identidad ni diferencia"), None),
    ("c9.kamma", "c9", "Kammaphala", L("O fruto do kamma na mesma continuidade", "Kamma's fruit in the same continuity", "El fruto del kamma en la misma continuidad"), None),
    ("c9.end", "c9", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 10 · Rūpavibhāga ──
    ("c10", None, "Rūpavibhāga", L("As 28 matérias", "The 28 kinds of matter", "Las 28 materias"), rp(*range(1, 29))),
    ("c10.intro", "c10", "Uddesa", L("Apresentação e definição", "Introduction and definition", "Presentación y definición"), None),
    ("c10.bhuta", "c10", "Mahābhūta (4)", L("Os 4 grandes elementos", "The 4 great elements", "Los 4 grandes elementos"), rp(1, 2, 3, 4)),
    ("c10.upada", "c10", "Upādārūpa (24)", L("As 24 matérias derivadas", "The 24 derived kinds of matter", "Las 24 materias derivadas"), rp(*range(5, 29))),
    ("c10.lak", "c10", "Lakkhaṇādi", L("Característica, função, manifestação, causa próxima", "Characteristic, function, manifestation, proximate cause", "Característica, función, manifestación, causa próxima"), None),
    ("c10.cakkhu", "c10.upada", "Cakkhu", L("O olho: de sabedoria e de carne", "The eye: of wisdom and of flesh", "El ojo: de sabiduría y de carne"), rp(5)),
    ("c10.pasada", "c10.upada", "Pasāda (5)", L("As cinco sensibilidades", "The five sensitivities", "Las cinco sensibilidades"), rp(5, 6, 7, 8, 9)),
    ("c10.bhava", "c10.upada", "Bhāva (2)", L("Feminilidade e masculinidade", "Femininity and masculinity", "Feminidad y masculinidad"), rp(14, 15)),
    ("c10.jivita", "c10.upada", "Jīvita · hadaya · āhāra", L("Vida, base do coração e nutrição", "Life, heart-base and nutriment", "Vida, base del corazón y nutrición"), rp(17, 16, 18)),
    ("c10.vinn", "c10.upada", "Viññatti (2)", L("As duas intimações", "The two intimations", "Las dos intimaciones"), rp(20, 21)),
    ("c10.anip", "c10.upada", "Ākāsa · vikāra · lakkhaṇa", L("Espaço, leveza…, acumulação, continuidade, velhice, impermanência", "Space, lightness…, growth, continuity, decay, impermanence", "Espacio, ligereza…, acumulación, continuidad, vejez, impermanencia"), rp(*range(19, 29))),
    ("c10.total", "c10", "Aṭṭhavīsati", L("Total: 28 matérias", "Total: 28 kinds of matter", "Total: 28 materias"), None),
    ("c10.samu", "c10", "Samuṭṭhāna", L("As origens da matéria", "The origins of matter", "Los orígenes de la materia"), None),
    ("c10.nipph", "c10", "Nipphanna · anipphanna", L("Concretas e não concretas", "Concrete and non-concrete", "Concretas y no concretas"), None),
    ("c10.mix", "c10", "Asaṅkara", L("Sem mistura no corpo", "No mixing in the body", "Sin mezcla en el cuerpo"), None),
    ("c10.kinds", "c10", "Ekavidhādi", L("Classificações: interna, faculdade, grosseira…", "Classifications: internal, faculty, gross…", "Clasificaciones: interna, facultad, burda…"), None),
    ("c10.kalapa", "c10", "Kalāpa · pavatti", L("Grupos de matéria no renascimento, por existência", "Groups of matter at rebirth, by existence", "Grupos de materia en el renacimiento, por existencia"), None),
    ("c10.end", "c10", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 11 · Nibbāna ──
    ("c11", None, "Nibbānaniddesa", L("O Nibbāna", "Nibbāna", "El Nibbāna"), ["nb_01"]),
    ("c11.intro", "c11", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c11.def", "c11", "Nibbāna", L("O que é o Nibbāna", "What Nibbāna is", "Qué es el Nibbāna"), None),
    ("c11.names", "c11", "Nibbānanāma", L("Os nomes do Nibbāna", "The names of Nibbāna", "Los nombres del Nibbāna"), None),
    ("c11.end", "c11", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 12 · Paññatti ──
    ("c12", None, "Paññattiniddesa", L("Realidade última e conceito", "Ultimate reality and concept", "Realidad última y concepto"), None),
]

# Chapter 9
put("c9.intro", [560, 561])
put("c9.places", [562], cue="3 bhava · 4 yoni · 5 gati · 7 viññāṇaṭṭhiti · 9 sattāvāsa")
put("c9.punna", [563], cue="8 cetanā → 9 vipāka")
put("c9.punna", [564], cue="nānākkhaṇikakamma + upanissaya = 2")
put("c9.punna", [565])
put("c9.punna", [566], cue="5 rūpa")
put("c9.punna", [567], cue="8")
put("c9.punna", [568], cue="8 + 8 = 16")
put("c9.punna", [569], cue="5")
put("c9.apunna", [570], cue="1")
put("c9.apunna", [571], cue="6 · 7")
put("c9.apunna", [572], cue="7")
put("c9.apunna", [573], cue="4")
put("c9.apunna", [574])
put("c9.anenja", [575], cue="4 arūpa")
put("c9.anenja", [576])
put("c9.yoni", range(577, 581))
put("c9.yoni", [581], cue="8 + 8 + 5 = 21")
put("c9.yoni", [582])
put("c9.yoni", [583], cue="7")
put("c9.yoni", [584])
put("c9.yoni", [585], cue="4")
put("c9.yoni", [586])
put("c9.sankanti", range(587, 600))
put("c9.sankanti", [599], cue="cuti → paṭisandhi")
put("c9.ekatta", range(600, 607))
put("c9.ekatta", [602], cue="paṭighosa · dīpa · muddā")
put("c9.ekatta", [604, 605], cue="khīra → dadhi")
put("c9.kamma", range(607, 621))
put("c9.kamma", [619, 620], cue="kaṭattā")
put("c9.end", [621])

# Chapter 10
put("c10.intro", [622, 623])
put("c10.intro", [624], cue="4 bhūta + 24 upādā = 28")
put("c10.bhuta", [625], tiles=rp(1, 2, 3, 4), cue="pathavī · āpo · tejo · vāyo = 4")
put("c10.bhuta", [626])
put("c10.upada", [627], tiles=rp(5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17))
put("c10.upada", [628], tiles=rp(16, 18, 20, 21, 19, 22, 23, 24))
put("c10.upada", [629], tiles=rp(25, 26, 27, 28), cue="24")
put("c10.upada", [630])
put("c10.bhuta", [631], tiles=rp(1, 4, 3, 2))
put("c10.lak", [632])
put("c10.lak", [633], cue="lakkhaṇa · rasa")
put("c10.lak", [634], cue="paccupaṭṭhāna · padaṭṭhāna")
put("c10.cakkhu", range(635, 657), tiles=rp(5))
put("c10.cakkhu", [635], tiles=rp(5), cue="paññācakkhu + maṃsacakkhu = 2")
put("c10.cakkhu", [636], cue="buddha · dhamma · samanta · ñāṇa · dibba = 5")
put("c10.cakkhu", [640], tiles=rp(5), cue="sasambhāra + pasāda = 2")
put("c10.cakkhu", [646], cue="14")
put("c10.cakkhu", [647], cue="10 × 4 = 40")
put("c10.cakkhu", [648], cue="40 + 4 = 44")
put("c10.pasada", range(657, 664), tiles=rp(5, 6, 7, 8, 9))
put("c10.pasada", [663], tiles=rp(5, 6, 7, 8, 9), cue="asampatta 2 · sampatta 3")
put("c10.bhava", range(664, 673), tiles=rp(14, 15))
put("c10.jivita", [673], tiles=rp(17))
put("c10.jivita", [674], tiles=rp(16))
put("c10.jivita", range(675, 678), tiles=rp(18))
put("c10.vinn", range(678, 683), tiles=rp(20))
put("c10.vinn", [682], tiles=rp(20), cue="6 citta → vāyo · 7 → calana")
put("c10.vinn", range(683, 688), tiles=rp(21))
put("c10.vinn", [686], tiles=rp(20, 21))
put("c10.vinn", [687], tiles=rp(20, 21))
put("c10.anip", [688], tiles=rp(19))
put("c10.anip", [689, 690], tiles=rp(22, 23, 24))
put("c10.anip", [691], tiles=rp(22, 23, 24), cue="āhāra · utu · citta = 3")
put("c10.anip", [692, 693], tiles=rp(25, 26))
put("c10.anip", [694], tiles=rp(27))
put("c10.total", [695], cue="4 + 24 = 28")
put("c10.total", [696, 697, 698])
put("c10.samu", [699], cue="kamma · utu · citta · āhāra = 4")
put("c10.samu", [700], cue="8 indriya + 1 hadaya + 2 viññatti = 11")
put("c10.samu", [701])
put("c10.samu", [702], cue="sadda 2 · lahutādi 3")
put("c10.samu", [703], cue="11 → 4")
put("c10.samu", [704], cue="11 + 1 + 3 + 11 + 2 = 28")
put("c10.samu", [705], cue="kamma 20 · citta 17 · utu 15 · āhāra 14")
put("c10.samu", [706], cue="20 + 17 + 15 + 14 = 66 · 66 + 2 = 68")
put("c10.samu", range(707, 724))
put("c10.nipph", [724], cue="18 nipphanna + 10 anipphanna = 28")
put("c10.nipph", [725])
put("c10.mix", range(726, 733))
put("c10.kinds", [733], cue="1")
put("c10.kinds", [734])
put("c10.kinds", [735], cue="5 ajjhattika + 23 bāhira = 28")
put("c10.kinds", [736], cue="8 indriya + 20 = 28")
put("c10.kinds", [737], cue="9 + 3 = 12 oḷārika")
put("c10.kinds", [738], cue="12 + 16 = 28")
put("c10.kinds", [739], cue="11 ekaja")
put("c10.kinds", [740], cue="1 dvija · 3 tija · 11 catuja")
put("c10.kinds", [741, 742])
put("c10.kalapa", [743, 744, 745])
put("c10.kalapa", [746], cue="kāya + vatthu + bhāva = 3 × 10 = 30")
put("c10.kalapa", [747], cue="2 × 10 = 20")
put("c10.kalapa", [748], cue="11")
put("c10.kalapa", [749], cue="8 + 1 = 9")
put("c10.kalapa", [750], cue="9 + 1 = 10")
put("c10.kalapa", [751], cue="7 dasaka")
put("c10.kalapa", [752, 753], cue="7 × 10 = 70")
put("c10.kalapa", [754, 755], cue="3 × 10 + 9 = 39")
put("c10.kalapa", [756], cue="9")
put("c10.kalapa", [757], cue="3 × 10 = 30")
put("c10.kalapa", [758])
put("c10.kalapa", [759], cue="28 − 1 = 27")
put("c10.kalapa", [760], cue="5")
put("c10.kalapa", [761], cue="kāma 4 · rūpa 3 · asañña 2 · bahiddhā 1")
put("c10.kalapa", [762, 763])
put("c10.kalapa", [764], cue="30 · 30 · 30")
put("c10.end", range(765, 768))

# Chapter 11
put("c11.intro", [768, 769])
put("c11.def", [770, 771], tiles=["nb_01"])
put("c11.names", range(772, 776), tiles=["nb_01"])
put("c11.end", [776, 777])

# Chapter 12
put("c12", [778], cue="paramattha + paññatti = 2")


JHANA_FACTORS = ct(8, 9, 12, 2, 5)
HINDRANCES = ct(18, 21, 25, 26, 17, 24, 27)

NODES += [
    # ── Chapter 13 · Sammuti ──
    ("c13", None, "Sammuti · paramattha", L("A pessoa como convenção", "The person as convention", "La persona como convención"), None),
    ("c13.vohara", "c13", "Puggalavohāra", L("Falas convencionais sobre 'pessoa'", "Conventional talk of a 'person'", "Hablas convencionales sobre 'persona'"), None),
    ("c13.ratha", "c13", "Ratha-upamā", L("Só agregados: o símile da carroça", "Only aggregates: the chariot simile", "Solo agregados: el símil del carro"), None),
    ("c13.end", "c13", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 14 · Rūpāvacarabhāvanā ──
    ("c14", None, "Rūpāvacarabhāvanā", L("Do preparo ao quarto jhāna", "From preparation to the fourth jhāna", "De la preparación al cuarto jhāna"), None),
    ("c14.intro", "c14", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c14.sila", "c14", "Sīlavisuddhi", L("Primeiro, a virtude purificada", "First, purified virtue", "Primero, la virtud purificada"), None),
    ("c14.palibodha", "c14", "Dasa palibodhā", L("Os dez impedimentos", "The ten impediments", "Los diez impedimentos"), None),
    ("c14.mitta", "c14", "Kalyāṇamitta", L("O bom amigo que dá o tema", "The good friend who gives the subject", "El buen amigo que da el tema"), None),
    ("c14.carita", "c14", "Cha caritā", L("Os seis temperamentos e o tema adequado", "The six temperaments and the fitting subject", "Los seis temperamentos y el tema adecuado"), None),
    ("c14.kamma", "c14", "Cattālīsa kammaṭṭhānāni", L("Os 40 temas de meditação", "The 40 meditation subjects", "Los 40 temas de meditación"), None),
    ("c14.kasina", "c14", "Pathavīkasiṇa", L("Lugar, preparo e o kasiṇa de terra", "Place, preparation and the earth kasiṇa", "Lugar, preparación y el kasiṇa de tierra"), None),
    ("c14.uggaha", "c14", "Uggahanimitta", L("O sinal de aprendizagem", "The learning sign", "El signo de aprendizaje"), None),
    ("c14.patibhaga", "c14", "Paṭibhāganimitta · upacāra", L("O sinal de contrapartida e o acesso", "The counterpart sign and access", "El signo de contrapartida y el acceso"), HINDRANCES),
    ("c14.rakkha", "c14", "Nimittarakkhā", L("Proteger o sinal", "Guarding the sign", "Proteger el signo"), None),
    ("c14.appana", "c14", "Appanāvīthi", L("A absorção no processo cognitivo", "Absorption in the cognitive process", "La absorción en el proceso cognitivo"), None),
    ("c14.jh1", "c14", "Paṭhamajjhāna", L("O primeiro jhāna: 5 fatores contra 5 impedimentos", "First jhāna: 5 factors against 5 hindrances", "Primer jhāna: 5 factores contra 5 impedimentos"), JHANA_FACTORS + HINDRANCES),
    ("c14.jh2", "c14", "Dutiyajjhāna", L("O segundo jhāna", "The second jhāna", "El segundo jhāna"), JHANA_FACTORS),
    ("c14.jh3", "c14", "Tatiyajjhāna", L("O terceiro jhāna", "The third jhāna", "El tercer jhāna"), JHANA_FACTORS),
    ("c14.jh4", "c14", "Catutthajjhāna", L("O quarto jhāna", "The fourth jhāna", "El cuarto jhāna"), JHANA_FACTORS),
    ("c14.five", "c14", "Pañcakanaya", L("O método quíntuplo", "The fivefold method", "El método quíntuple"), None),
    ("c14.end", "c14", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 15 · Arūpāvacarabhāvanā ──
    ("c15", None, "Arūpāvacarabhāvanā", L("Os quatro imateriais", "The four immaterial attainments", "Los cuatro inmateriales"), None),
    ("c15.intro", "c15", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c15.why", "c15", "Rūpe ādīnava", L("Por que deixar a matéria", "Why leave matter behind", "Por qué dejar la materia"), None),
    ("c15.a1", "c15", "Ākāsānañcāyatana", L("Espaço infinito", "Infinite space", "Espacio infinito"), None),
    ("c15.a2", "c15", "Viññāṇañcāyatana", L("Consciência infinita", "Infinite consciousness", "Conciencia infinita"), None),
    ("c15.a3", "c15", "Ākiñcaññāyatana", L("Nada", "Nothingness", "Nada"), None),
    ("c15.a4", "c15", "Nevasaññānāsaññāyatana", L("Nem-saññā-nem-não-saññā", "Neither-saññā-nor-non-saññā", "Ni-saññā-ni-no-saññā"), ct(3)),
    ("c15.sum", "c15", "Ārammaṇātikkama", L("Superação do objeto, não dos fatores", "Surmounting the object, not the factors", "Superación del objeto, no de los factores"), None),
    ("c15.end", "c15", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 16 · Abhiññā ──
    ("c16", None, "Abhiññāniddesa", L("Os cinco conhecimentos diretos", "The five direct knowledges", "Los cinco conocimientos directos"), None),
    ("c16.intro", "c16", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c16.list", "c16", "Pañca abhiññā", L("As cinco abhiññās", "The five abhiññās", "Las cinco abhiññās"), None),
    ("c16.prep", "c16", "Cittadamana", L("Domar o citta: 14 modos e 8 fatores", "Taming the citta: 14 modes and 8 factors", "Domar el citta: 14 modos y 8 factores"), None),
    ("c16.iddhi", "c16", "Iddhividha", L("Os poderes supranormais", "Supernormal powers", "Los poderes supranormales"), None),
    ("c16.sota", "c16", "Dibbasota", L("O ouvido divino", "The divine ear", "El oído divino"), None),
    ("c16.ceto", "c16", "Cetopariyañāṇa", L("Conhecer o citta alheio", "Knowing others' citta", "Conocer el citta ajeno"), None),
    ("c16.pubbe", "c16", "Pubbenivāsānussati", L("Recordar vidas passadas", "Recollecting past lives", "Recordar vidas pasadas"), None),
    ("c16.dibba", "c16", "Dibbacakkhu", L("O olho divino", "The divine eye", "El ojo divino"), None),
    ("c16.end", "c16", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
]

# Chapter 13
put("c13.vohara", range(779, 785))
put("c13.ratha", [785])
put("c13.ratha", [786], cue="aṅga → ratha · khandha → satta")
put("c13.end", [787, 788])

# Chapter 14
put("c14.intro", [789])
put("c14.sila", range(790, 798))
put("c14.sila", [792], cue="cāritta + vāritta = 2")
put("c14.palibodha", [798, 800])
put("c14.palibodha", [799], cue="āvāsa · kula · lābha · gaṇa · kamma · addhāna · ñāti · ābādha · gantha · iddhi = 10")
put("c14.mitta", range(801, 804))
put("c14.carita", [804], cue="rāga · dosa · moha · saddhā · buddhi · vitakka = 6")
put("c14.carita", [805], cue="64")
put("c14.carita", [806], cue="rāga → 10 + 1 = 11")
put("c14.carita", [807], cue="dosa → 4 + 4 = 8")
put("c14.carita", [808], cue="moha, vitakka → ānāpāna")
put("c14.carita", [809])
put("c14.carita", [810], cue="saddhā → 6 · buddhi → 4")
put("c14.carita", [811, 812])
put("c14.kamma", [813])
put("c14.kamma", [814], cue="10 + 10 + 10 + 4 + 4 + 1 + 1 = 40")
put("c14.kamma", [815])
put("c14.kamma", [816], cue="13 upacāra + 27 appanā = 40")
put("c14.kamma", [817], cue="10 + 1 → 4 jhāna")
put("c14.kamma", [818], cue="10 + 1 = 11 → 1 jhāna")
put("c14.kamma", [819], cue="3 → 3 jhāna · 1 + 4 → 4 jhāna")
put("c14.kamma", [820], cue="ārammaṇa · aṅga")
put("c14.kamma", [821], cue="10 kasiṇa")
put("c14.kamma", [822])
put("c14.kamma", [823], cue="10 + 10 + 1 + 1 = 22")
put("c14.kamma", [824], cue="10 + 1 + 1 = 12")
put("c14.kamma", [825], cue="12 + 1 = 13")
put("c14.kamma", [826])
put("c14.kamma", [827], cue="9 + 10 = 19")
put("c14.kamma", [828, 829])
put("c14.kamma", [830])
put("c14.kamma", [831], cue="5 + 35 = 40")
put("c14.kamma", [832], cue="10 − 1 = 9")
put("c14.kamma", [833, 834, 835])
put("c14.kasina", range(836, 855))
put("c14.kasina", [839], cue="5 aṅga")
put("c14.kasina", [849], cue="1 vidatthi + 4 aṅgula")
put("c14.uggaha", range(855, 869))
put("c14.uggaha", [857], cue="pathavī, pathavī")
put("c14.patibhaga", range(869, 881))
put("c14.patibhaga", [869], tiles=HINDRANCES, cue="5 nīvaraṇa")
put("c14.patibhaga", [877], cue="upacāra + appanā = 2")
put("c14.rakkha", range(881, 891))
put("c14.rakkha", [885], cue="āvāsa · gocara · bhassa · puggala · bhojana · utu · iriyāpatha = 7")
put("c14.rakkha", [888], cue="10")
put("c14.appana", range(891, 909))
put("c14.appana", [896], cue="1 āvajjana + 4 / 5 javana")
put("c14.appana", [900, 901], cue="parikamma · upacāra · anuloma · gotrabhū · appanā")
put("c14.appana", [902], cue="appanā → 4 / 5")
put("c14.jh1", [909], tiles=HINDRANCES, cue="5 nīvaraṇa")
put("c14.jh1", [910], tiles=JHANA_FACTORS, cue="vitakka · vicāra · pīti · sukha · ekaggatā = 5")
put("c14.jh1", [911])
put("c14.jh1", [912], tiles=ct(5, 18), cue="samādhi ✕ kāmacchanda")
put("c14.jh1", [913], tiles=ct(12, 21), cue="pīti ✕ byāpāda")
put("c14.jh1", [914], tiles=ct(8, 25, 26), cue="vitakka ✕ thīnamiddha")
put("c14.jh1", [915], tiles=ct(2, 17, 24), cue="sukha ✕ uddhaccakukkucca")
put("c14.jh1", [916], tiles=ct(9, 27), cue="vicāra ✕ vicikicchā")
put("c14.jh1", [917], cue="− 5 · + 5")
put("c14.jh1", range(918, 925))
put("c14.jh1", [925], cue="āvajjana · samāpajjana · adhiṭṭhāna · vuṭṭhāna · paccavekkhaṇa = 5")
put("c14.jh1", [926, 927])
put("c14.jh1", [928], cue="hānabhāgiya")
put("c14.jh1", [929], cue="ṭhitibhāgiya")
put("c14.jh1", [930], cue="visesabhāgiya")
put("c14.jh1", [931], cue="nibbedhabhāgiya")
put("c14.jh1", [932])
put("c14.jh2", range(933, 946))
put("c14.jh2", [937], tiles=ct(8), cue="vitakka ✕")
put("c14.jh2", [943], tiles=ct(12, 2, 5), cue="pīti · sukha · ekaggatā = 3")
put("c14.jh2", [944], cue="5 − 2 = 3")
put("c14.jh3", range(946, 960))
put("c14.jh3", [951], tiles=ct(12), cue="pīti ✕")
put("c14.jh3", [957], tiles=ct(2, 5), cue="sukha · ekaggatā = 2")
put("c14.jh3", [958], cue="3 − 1 = 2")
put("c14.jh4", range(960, 976))
put("c14.jh4", [966], tiles=ct(2, 5), cue="sukha ✕ · upekkhā, ekaggatā")
put("c14.jh4", [972], tiles=ct(2, 5), cue="upekkhā · ekaggatā = 2")
put("c14.five", [976], cue="2 → 2 + 3")
put("c14.five", [977], cue="4 → 5")
put("c14.end", [978, 979])

# Chapter 15
put("c15.intro", [980, 981])
put("c15.why", range(982, 988))
put("c15.a1", range(988, 997))
put("c15.a1", [989], cue="ananto ākāso")
put("c15.a1", [995, 996], cue="3 / 4 javana · 4 / 5 appanā")
put("c15.a2", range(997, 1007))
put("c15.a2", [1000], cue="viññāṇaṃ, viññāṇaṃ")
put("c15.a2", [1001], cue="ananto, ananto")
put("c15.a3", range(1007, 1020))
put("c15.a3", [1011], cue="natthi kiñci · suññaṃ")
put("c15.a4", range(1020, 1038))
put("c15.a4", [1024], cue="santaṃ, santaṃ")
put("c15.a4", [1033], tiles=ct(3), cue="n'eva saññā · nāsaññā")
put("c15.a4", [1036], tiles=ct(3), cue="nevasaññā")
put("c15.a4", [1037], tiles=ct(3), cue="nāsaññā")
put("c15.sum", [1038], cue="rūpa → ākāsa → viññāṇa → natthibhāva")
put("c15.sum", [1039], cue="ārammaṇātikkama")
put("c15.sum", [1040])
put("c15.end", [1041, 1042])

# Chapter 16
put("c16.intro", range(1043, 1048))
put("c16.intro", [1044], cue="8 samāpatti")
put("c16.list", [1048], cue="dibbacakkhu · dibbasota · iddhividha · cetopariya · pubbenivāsa = 5")
put("c16.prep", [1049], cue="14")
put("c16.prep", [1050, 1051], cue="8 aṅga")
put("c16.iddhi", range(1052, 1058))
put("c16.iddhi", [1053, 1054], cue="sataṃ · sahassaṃ")
put("c16.sota", range(1058, 1069))
put("c16.sota", [1063], cue="parikamma · upacāra · anuloma · gotrabhū · appanā")
put("c16.ceto", range(1069, 1076))
put("c16.ceto", [1071, 1072], cue="somanassa → ratta · domanassa → kāḷa · upekkhā → tela")
put("c16.pubbe", range(1076, 1086))
put("c16.dibba", range(1086, 1103))
put("c16.dibba", [1087], cue="tejo · odāta · āloka = 3")
put("c16.end", [1103])


NODES += [
    # ── Chapter 17 · Abhiññāniddesa (os sete conhecimentos e seus objetos) ──
    ("c17", None, "Abhiññāvibhāga", L("A ordem dos objetos dos sete conhecimentos", "The order of objects of the seven knowledges", "El orden de los objetos de los siete conocimientos"), None),
    ("c17.intro", "c17", "Uddesa", L("Apresentação e as quatro tríades", "Introduction and the four triads", "Presentación y las cuatro tríadas"), None),
    ("c17.iddhi", "c17", "Iddhividha", L("Os poderes supranormais: objeto limitado, sublime, interno, externo", "Supernormal powers: limited, sublime, internal, external", "Los poderes supranormales: limitado, sublime, interno, externo"), None),
    ("c17.sota", "c17", "Dibbasota", L("O ouvido divino: presente, limitado, externo, interno", "The divine ear: present, limited, external, internal", "El oído divino: presente, limitado, externo, interno"), None),
    ("c17.ceto", "c17", "Cetopariyañāṇa", L("Conhecer o citta alheio: a ordem dos objetos", "Knowing others' citta: the order of objects", "Conocer el citta ajeno: el orden de los objetos"), None),
    ("c17.present", "c17.ceto", "Paccuppanna", L("O presente: por momento, por continuidade, por período", "The present: by moment, continuity, period", "El presente: por momento, continuidad, período"), None),
    ("c17.pubbe", "c17", "Pubbenivāsānussati", L("Recordar as vidas passadas", "Recollecting past lives", "Recordar las vidas pasadas"), None),
    ("c17.dibba", "c17", "Dibbacakkhu", L("O olho divino", "The divine eye", "El ojo divino"), None),
    ("c17.anagata", "c17", "Anāgata", L("O conhecimento do futuro", "Knowledge of the future", "El conocimiento del futuro"), None),
    ("c17.kamma", "c17", "Yathākammūpaga", L("Como os seres vão conforme o kamma", "How beings go according to kamma", "Cómo los seres van según el kamma"), None),
    ("c17.end", "c17", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 18 · Paññābhāvanāniddesa ──
    ("c18", None, "Paññābhāvanā", L("O desenvolvimento da paññā", "The development of paññā", "El desarrollo de la paññā"), ct(52)),
    ("c18.intro", "c18", "Uddesa", L("Apresentação e definição da paññā", "Introduction and definition of paññā", "Presentación y definición de la paññā"), None),
    ("c18.dist", "c18", "Saññā · viññāṇa · paññā", L("A diferença entre saññā, consciência e paññā", "The difference between saññā, consciousness and paññā", "La diferencia entre saññā, conciencia y paññā"), ct(3, 52)),
    ("c18.kinds", "c18", "Tividhā paññā", L("Paññā de pensamento, de ouvir e de desenvolvimento", "Paññā of thought, of hearing and of development", "Paññā de pensamiento, de escucha y de desarrollo"), None),
    ("c18.patisam", "c18", "Paṭisambhidā (4)", L("As quatro discriminações analíticas", "The four analytical discriminations", "Las cuatro discriminaciones analíticas"), None),
    ("c18.soil", "c18", "Pathavī · visuddhi", L("O solo da paññā e as cinco purificações", "The soil of paññā and the five purifications", "El suelo de la paññā y las cinco purificaciones"), None),
    ("c18.khandha", "c18", "Pañcakkhandha", L("Os cinco agregados", "The five aggregates", "Los cinco agregados"), None),
    ("c18.rupa", "c18.khandha", "Rūpakkhandha", L("Agregado da matéria: 28 tipos", "Aggregate of matter: 28 kinds", "Agregado de la materia: 28 tipos"), rp(*range(1, 29))),
    ("c18.vedana", "c18.khandha", "Vedanākkhandha", L("Agregado da vedanā", "Aggregate of feeling", "Agregado de la sensación"), ct(2)),
    ("c18.sanna", "c18.khandha", "Saññākkhandha", L("Agregado da saññā", "Aggregate of perception", "Agregado de la percepción"), ct(3)),
    ("c18.sankhara", "c18.khandha", "Saṅkhārakkhandha", L("Agregado das formações", "Aggregate of formations", "Agregado de las formaciones"), ct(4, 5, 6, 7, 8, 9, 10, 11, 12, 13)),
    ("c18.vinn", "c18.khandha", "Viññāṇakkhandha", L("Agregado da consciência", "Aggregate of consciousness", "Agregado de la conciencia"), None),
    ("c18.nama", "c18", "Nāmarūpa", L("Mente e matéria, e nenhum ser", "Mind and matter, and no being", "Mente y materia, y ningún ser"), None),
    ("c18.convention", "c18", "Saññā 'satta'", L("'Ser' como convenção, como o carro", "'Being' as convention, like the chariot", "'Ser' como convención, como el carro"), None),
    ("c18.puppet", "c18", "Dārupuppalaka", L("O boneco de madeira e as cordas", "The wooden puppet and the strings", "El muñeco de madera y las cuerdas"), None),
    ("c18.stakes", "c18", "Dve daṇḍā", L("As duas estacas que se apoiam", "The two stakes leaning on each other", "Las dos estacas que se apoyan"), None),
    ("c18.mutual", "c18", "Nāma-rūpa paccaya", L("Mente e matéria dependem uma da outra", "Mind and matter depend on each other", "Mente y materia dependen una de la otra"), None),
    ("c18.blind", "c18", "Andha · paṅgu · barco", L("O cego, o paralítico e o barco no oceano", "The blind man, the lame man and the boat on the ocean", "El ciego, el paralítico y el barco en el océano"), None),
    ("c18.purity", "c18", "Diṭṭhivisuddhi", L("A purificação da visão", "The purification of view", "La purificación de la visión"), None),
    ("c18.end", "c18", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 19 · Kaṅkhāvitaraṇa ──
    ("c19", None, "Kaṅkhāvitaraṇa", L("A superação da dúvida", "Overcoming doubt", "La superación de la duda"), None),
    ("c19.intro", "c19", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c19.body", "c19", "Dvattiṃsakoṭṭhāsa", L("As trinta e duas partes do corpo", "The thirty-two parts of the body", "Las treinta y dos partes del cuerpo"), None),
    ("c19.causes", "c19", "Hetupaccaya", L("As quatro causas e a condição", "The four causes and the condition", "Las cuatro causas y la condición"), ct(14, 18, 19, 4)),
    ("c19.roles", "c19", "Jananaka · upatthambhaka", L("A causa como mãe e pai; o alimento como ama", "The cause as mother and father; the food as nurse", "La causa como madre y padre; el alimento como nodriza"), None),
    ("c19.visual", "c19", "Paṭiccasamuppāda do olho", L("Dependendo do olho e das formas, surge a visão", "Depending on eye and forms, seeing arises", "Dependiendo del ojo y las formas, surge la visión"), None),
    ("c19.three", "c19", "Tikāla", L("As três épocas", "The three times", "Los tres tiempos"), None),
    ("c19.doubts", "c19", "Kaṅkhā (16)", L("As dúvidas superadas: 5 + 5 + 6", "The doubts overcome: 5 + 5 + 6", "Las dudas superadas: 5 + 5 + 6"), None),
    ("c19.kamma", "c19", "Kamma", L("Kamma por tempo, por peso, por função", "Kamma by time, by weight, by function", "Kamma por tiempo, por peso, por función"), None),
    ("c19.noagent", "c19", "Nirattaka", L("Nenhum realizador, nenhum experienciador", "No doer, no experiencer", "Ningún hacedor, ningún experimentador"), None),
    ("c19.seeds", "c19", "Sāsana-upamā", L("O início não se conhece: sementes e árvores", "The beginning is unknown: seeds and trees", "El inicio no se conoce: semillas y árboles"), None),
    ("c19.views", "c19", "Diṭṭhigata", L("As sessenta e duas visões", "The sixty-two views", "Las sesenta y dos visiones"), None),
    ("c19.fire", "c19", "Aggi-upamā", L("O fogo que não está no sol nem na gema", "The fire not in the sun nor the gem", "El fuego que no está en el sol ni en la gema"), None),
    ("c19.emptiness", "c19", "Suññatā", L("Vazio um do outro: sem fruto sem kamma", "Empty of each other: no fruit without kamma", "Vacíos uno del otro: no hay fruto sin kamma"), None),
    ("c19.end", "c19", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 20 · Udayabbayañāṇa ──
    ("c20", None, "Udayabbayañāṇa", L("Surgimento e desaparecimento: a visão profunda", "Arising and passing away: insight", "Surgimiento y desaparición: la visión profunda"), None),
    ("c20.intro", "c20", "Uddesa", L("Apresentação e o caminho e o não-caminho", "Introduction and the path and non-path", "Presentación y el camino y el no-camino"), None),
    ("c20.udaya", "c20", "Udaya · vaya", L("Surgimento e desaparecimento de um dhamma", "Arising and passing of a dhamma", "Surgimiento y desaparición de un dhamma"), None),
    ("c20.nothing", "c20", "Ākāsa · āluṭa", L("Nada se acumula: o símile do alaúde", "Nothing accumulates: the lute simile", "Nada se acumula: el símil del laúd"), None),
    ("c20.fifty", "c20", "Paññāsa lakkhaṇa", L("As cinquenta características", "The fifty characteristics", "Las cincuenta características"), None),
    ("c20.similes", "c20", "Dasa upamā", L("Linha na água, bananeira, sonho, ilusão", "Line on water, banana tree, dream, illusion", "Línea en el agua, bananero, sueño, ilusión"), None),
    ("c20.first", "c20", "Taruṇavipassanā", L("O primeiro conhecimento, ainda tenro", "The first knowledge, still tender", "El primer conocimiento, aún tierno"), None),
    ("c20.upakkilesa", "c20", "Vipassanūpakkilesa (10)", L("As dez imperfeições da visão profunda", "The ten imperfections of insight", "Las diez imperfecciones de la visión profunda"), ct(12, 35, 36, 52, 28, 29, 2, 34, 11)),
    ("c20.obhasa", "c20", "Obhāsa", L("O brilho, e o engano de 'alcancei o caminho'", "Radiance, and the mistake 'I attained the path'", "El brillo, y el error 'he alcanzado el camino'"), None),
    ("c20.piti", "c20", "Pīti", L("A pīti da visão profunda", "The pīti of insight", "La pīti de la visión profunda"), ct(12)),
    ("c20.passaddhi", "c20", "Passaddhi", L("A tranquilidade, a leveza, a maleabilidade", "Tranquility, lightness, pliancy", "Tranquilidad, ligereza, maleabilidad"), ct(35, 36, 37, 38, 39, 40)),
    ("c20.bliss", "c20", "Sukha lokuttara", L("O deleite sobre-humano e o cabana vazia", "Superhuman delight and the empty hut", "El deleite sobrehumano y la cabaña vacía"), None),
    ("c20.path", "c20", "Maggāmagga", L("O caminho e o não-caminho", "Path and non-path", "Camino y no-camino"), None),
    ("c20.end", "c20", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
]

# Chapter 17
put("c17.intro", range(1104, 1108))
put("c17.intro", [1104], cue="5 + 2 = 7 abhiññā")
put("c17.iddhi", range(1108, 1116), cue="corpo invisível (limitado) · visível (sublime) · tempo · interno · externo")
put("c17.iddhi", [1113], cue="presente")
put("c17.sota", range(1116, 1119), cue="4 dhamma: presente, limitado, externo, interno")
put("c17.ceto", range(1119, 1123), cue="limitado · sublime · caminho · imensurável")
put("c17.ceto", [1120], cue="limitado / sublime")
put("c17.ceto", [1121], cue="imensurável")
put("c17.ceto", [1123, 1124], cue="sete dias · passado · futuro")
put("c17.present", range(1125, 1128), cue="momento (3) · continuidade (1–2) · período (1 existência)")
put("c17.ceto", range(1128, 1135))
put("c17.ceto", range(1135, 1143), cue="javana 4 ou 5 · último = abhiññā")
put("c17.ceto", [1142], cue="externo")
put("c17.pubbe", range(1143, 1153))
put("c17.pubbe", [1147], cue="passado exclusivo")
put("c17.dibba", range(1153, 1155), cue="4 dhamma")
put("c17.anagata", range(1155, 1164))
put("c17.anagata", [1159], cue="futuro exclusivo")
put("c17.kamma", range(1164, 1168), cue="5 divisões")
put("c17.end", [1168, 1169])

# Chapter 18
put("c18.intro", [1170, 1171, 1172])
put("c18.dist", [1173], tiles=ct(52), cue="paññā de visão profunda, com o citta meritório")
put("c18.dist", range(1174, 1179), tiles=ct(3, 52))
put("c18.dist", [1175], tiles=ct(3), cue="saññā: apenas percebe")
put("c18.dist", [1179], tiles=ct(52), cue="paññā: destrói a escuridão da ilusão")
put("c18.dist", [1180], tiles=ct(52))
put("c18.kinds", range(1181, 1186), cue="1 · 2 (mundana, supramundana) · 3 (pensamento, ouvir, desenvolvimento)")
put("c18.patisam", range(1186, 1192), cue="4 paṭisambhidā")
put("c18.patisam", [1187], cue="5 atthā")
put("c18.patisam", [1188], cue="5 dhammā")
put("c18.soil", range(1192, 1195), cue="5 visuddhi")
put("c18.khandha", [1195], cue="5 khandha")
put("c18.rupa", [1197], cue="28")
put("c18.rupa", [1202], cue="4 + 24 = 28")
put("c18.vedana", [1198], tiles=ct(2))
put("c18.sanna", [1199], tiles=ct(3))
put("c18.sankhara", [1200], tiles=ct(4, 5, 6, 7, 8, 9, 10, 11, 12, 13))
put("c18.vinn", [1201])
put("c18.vinn", [1203], cue="81 cittas mundanos")
put("c18.nama", [1204, 1205, 1206, 1207, 1208, 1209], cue="nāma: 4 · rūpa: 1")
put("c18.convention", [1210], cue="carro = partes · ser = agregados")
put("c18.puppet", range(1211, 1214))
put("c18.stakes", [1214, 1215])
put("c18.mutual", range(1216, 1224))
put("c18.blind", [1221, 1222, 1223])
put("c18.purity", [1224])
put("c18.purity", [1225, 1226])
put("c18.end", [1226])

# Chapter 19
put("c19.intro", [1227, 1228])
put("c19.body", range(1229, 1232), cue="32 partes")
put("c19.causes", [1232], cue="avijjā · taṇhā · upādāna · kamma = 4 + āhāra")
put("c19.roles", [1233, 1234, 1235])
put("c19.visual", range(1236, 1239), cue="olho + forma + luz → consciência")
put("c19.three", [1238, 1239], cue="passado · presente · futuro")
put("c19.doubts", [1240], cue="5 + 5")
put("c19.doubts", [1241], cue="6 (presente) → total 16")
put("c19.kamma", [1243], cue="4 por tempo")
put("c19.kamma", [1244], cue="4 por peso")
put("c19.kamma", [1245], cue="4 por função")
put("c19.noagent", range(1246, 1252))
put("c19.views", [1251], cue="62")
put("c19.seeds", [1249, 1250])
put("c19.fire", [1254, 1255, 1256, 1257])
put("c19.emptiness", [1258])
put("c19.end", [1259, 1260, 1261, 1262])

# Chapter 20
put("c20.intro", [1263, 1264, 1265])
put("c20.udaya", [1264], cue="udaya · vaya")
put("c20.nothing", range(1266, 1270))
put("c20.fifty", range(1270, 1272), cue="5 × 10 = 50")
put("c20.similes", range(1274, 1276), cue="4 símiles")
put("c20.first", [1276, 1277])
put("c20.upakkilesa", [1278], cue="10")
put("c20.upakkilesa", [1279], cue="brilho · pīti · passaddhi · ñāṇa · saddhā · sati · sukha · upekkhā · viriya · nikanti = 10")
put("c20.obhasa", [1282, 1283, 1284])
put("c20.piti", [1285], cue="5 tipos de pīti")
put("c20.passaddhi", [1286, 1287], cue="kāya + citta")
put("c20.bliss", [1288, 1289, 1290])
put("c20.path", [1291, 1292, 1293, 1294, 1295, 1296, 1297], cue="caminho = conhecimento de visão profunda")
put("c18.rupa", [1196], cue="passado, futuro, presente · interno, externo")
put("c19.kamma", [1242], cue="vidas: esta, próxima, subsequentes, ineficaz")
put("c19.views", [1252, 1253])
put("c20.fifty", [1272, 1273], cue="ocorrência e cessação de cada agregado")
put("c20.upakkilesa", [1280, 1281], cue="só para quem pratica corretamente")
put("c20.end", [])


NODES += [
    # ── Chapter 21 · Vipassanā ápice e conformidade ──
    ("c21", None, "Vipassanāvīthi · ñāṇa", L("O ápice da visão profunda e os nove conhecimentos", "The peak of insight and the nine knowledges", "El ápice de la visión profunda y los nueve conocimientos"), None),
    ("c21.intro", "c21", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c21.eight", "c21", "Aṭṭha ñāṇāni", L("Os oito conhecimentos, e o nono", "The eight knowledges, and the ninth", "Los ocho conocimientos, y el noveno"), None),
    ("c21.anuloma", "c21", "Saccānulomañāṇa", L("O conhecimento de conformidade com a verdade", "The knowledge of conformity to truth", "El conocimiento de conformidad con la verdad"), None),
    ("c21.upekkha", "c21", "Saṅkhārupekkhā", L("A equanimidade em relação às formações", "Equanimity towards formations", "La ecuanimidad hacia las formaciones"), None),
    ("c21.javana", "c21", "Parikamma · upacāra · anuloma", L("Preparação, acesso e conformidade", "Preparation, access and conformity", "Preparación, acceso y conformidad"), None),
    ("c21.names", "c21", "Nomes do ápice", L("Os nomes louvados pelo Sábio", "The names praised by the Sage", "Los nombres alabados por el Sabio"), None),
    ("c21.gotrabhu", "c21", "Gotrabhū", L("A mudança de linhagem, rumo ao Nibbāna", "Change of lineage, towards Nibbāna", "El cambio de linaje, hacia el Nibbāna"), None),
    ("c21.end", "c21", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 22 · Maggañāṇa · phala · paccavekkhaṇā ──
    ("c22", None, "Maggañāṇa · phala", L("Os quatro caminhos e seus frutos", "The four paths and their fruits", "Los cuatro caminos y sus frutos"), None),
    ("c22.intro", "c22", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c22.gotrabhu", "c22", "Gotrabhū · entre ambos", L("A mudança de linhagem, entre o mundano e o caminho", "Change of lineage, between the worldly and the path", "El cambio de linaje, entre lo mundano y el camino"), None),
    ("c22.maggo", "c22", "Ñāṇadassana · magga", L("O conhecimento e visão do caminho", "The knowledge and vision of the path", "El conocimiento y visión del camino"), None),
    ("c22.phala", "c22", "Phalacitta", L("Os cittas de fruição", "The fruition cittas", "Los cittas de fruición"), None),
    ("c22.sotapanna", "c22", "Sotāpanna", L("A entrada na corrente", "Stream-entry", "La entrada en la corriente"), None),
    ("c22.review", "c22", "Paccavekkhaṇā", L("A revisão: dezenove conhecimentos e cinco campos", "Reviewing: nineteen knowledges and five fields", "La revisión: diecinueve conocimientos y cinco campos"), None),
    ("c22.sakadagami", "c22", "Sakadāgāmī", L("O uma-vez-retornante", "The once-returner", "El que vuelve una vez"), None),
    ("c22.anagami", "c22", "Anāgāmī", L("O não-retornante", "The non-returner", "El no retornante"), None),
    ("c22.arahant", "c22", "Arahatta", L("O Arahant, o campo supremo de mérito", "The Arahant, the supreme field of merit", "El Arahant, el campo supremo de mérito"), None),
    ("c22.end", "c22", "Nigamana", L("Conclusão das quatro purificações", "Conclusion of the four purifications", "Conclusión de las cuatro purificaciones"), None),
    # ── Chapter 23 · Pahāna e kicca dos conhecimentos ──
    ("c23", None, "Pahānakicca", L("O que cada conhecimento abandona e realiza", "What each knowledge abandons and realises", "Lo que cada conocimiento abandona y realiza"), None),
    ("c23.intro", "c23", "Uddesa", L("Apresentação", "Introduction", "Presentación"), None),
    ("c23.kicca", "c23", "Kicca (4)", L("As quatro funções: compreender, abandonar, realizar, desenvolver", "The four functions: comprehending, abandoning, realising, developing", "Las cuatro funciones: comprender, abandonar, realizar, desarrollar"), None),
    ("c23.lamp", "c23", "Dīpa-upamā", L("O símile da lâmpada", "The lamp simile", "El símil de la lámpara"), None),
    ("c23.sun", "c23", "Sūriya-upamā", L("O símile do sol", "The sun simile", "El símil del sol"), None),
    ("c23.ship", "c23", "Nāvā-upamā", L("O símile do grande navio", "The great ship simile", "El símil del gran barco"), None),
    ("c23.lokut", "c23", "Lokuttara bhāvanā", L("O desenvolvimento supramundano", "Supramundane development", "El desarrollo supramundano"), None),
    ("c23.end", "c23", "Nigamana", L("Conclusão do capítulo", "Chapter conclusion", "Conclusión del capítulo"), None),
    # ── Chapter 24 · Paccaya e colofão ──
    ("c24", None, "Paccayaniddesa · colofão", L("As condições e o colofão do tratado", "The conditions and the colophon", "Las condiciones y el colofón"), None),
    ("c24.intro", "c24", "Uddesa", L("Apresentação das condições", "Introduction to the conditions", "Presentación de las condiciones"), None),
    ("c24.paccaya", "c24", "Paccaya (24)", L("As condições entre matéria, mente e misto", "Conditions among matter, mind and the mixed", "Las condiciones entre materia, mente y mixto"), None),
    ("c24.time", "c24", "Kāla", L("As condições quanto ao tempo", "The conditions by time", "Las condiciones según el tiempo"), None),
    ("c24.colophon", "c24", "Colofão", L("Louvor, dedicatória e local de composição", "Praise, dedication and place of composition", "Alabanza, dedicatoria y lugar de composición"), None),
    ("c24.wish", "c24", "Pattidāna", L("Dedicação do mérito a todos os seres", "Dedication of merit to all beings", "Dedicación del mérito a todos los seres"), None),
    ("c24.bless", "c24", "Maṅgala", L("Bênçãos: chuva, reis, mosteiro", "Blessings: rain, kings, the monastery", "Bendiciones: lluvia, reyes, monasterio"), None),
    ("c24.end", "c24", "Nigamana", L("Final do tratado", "End of the treatise", "Fin del tratado"), None),
]

# Chapter 21
put("c21.intro", [1298, 1299, 1300, 1301], cue="8 + 1 = 9")
put("c21.eight", [1299], cue="8 ñāṇa")
put("c21.eight", [1300], cue="udayabbaya · bhaṅga · bhaya · ādīnava · nibbidā · muñcitukamyatā · paṭisaṅkhā · saṅkhārupekkhā")
put("c21.eight", [1301], cue="saṅkhārupekkhā = 8º")
put("c21.anuloma", [1302, 1303, 1304, 1305, 1306], cue="anuloma · ápice = mudança de linhagem")
put("c21.upekkha", [1307, 1308, 1309, 1310], cue="formações como impermanentes")
put("c21.javana", [1311, 1312, 1313], cue="parikamma → upacāra → anuloma")
put("c21.names", [1314, 1315, 1316, 1317], cue="8 conhecimentos anteriores")
put("c21.gotrabhu", [1316, 1318], cue="gotrabhū · Nibbāna como linhagem")
put("c21.end", [1318])

# Chapter 22
put("c22.intro", [1319])
put("c22.gotrabhu", [1319, 1320, 1321, 1322], cue="entre o mundano e o caminho")
put("c22.maggo", [1323, 1324, 1325, 1326, 1327, 1328, 1329], cue="sem-sinal · incondicionado · Nibbāna · 6 condições")
put("c22.maggo", [1330, 1331, 1332], cue="conformidade e mudança de linhagem: um só processo")
put("c22.maggo", [1333, 1334, 1335, 1336, 1337], cue="destrói cobiça, ódio e ilusão · fecha os apāya")
put("c22.maggo", [1338], cue="ñāṇadassana")
put("c22.phala", [1339, 1340, 1341, 1342, 1343], cue="2 ou 3 fruições")
put("c22.sotapanna", [1344], cue="sotāpanna")
put("c22.review", [1345, 1346, 1347, 1348, 1349], cue="19 conhecimentos de revisão · 5 campos")
put("c22.sakadagami", [1350, 1351, 1352, 1353, 1354, 1355], cue="atenuação da má-vontade e do desejo sensual")
put("c22.anagami", [1356, 1357, 1358, 1359, 1360, 1361, 1362, 1363, 1364, 1365], cue="destruição total da má-vontade e do desejo sensual")
put("c22.arahant", [1366, 1367, 1368, 1369, 1370, 1371, 1372], cue="8ª pessoa nobre")
put("c22.end", [1373, 1374])

# Chapter 23
put("c23.intro", [1375, 1376, 1377])
put("c23.kicca", [1378, 1379], cue="compreender · abandonar · realizar · desenvolver = 4")
put("c23.lamp", [1380, 1381, 1382], cue="4 funções num único momento")
put("c23.sun", [1385, 1386], cue="4 funções")
put("c23.ship", [1387, 1388, 1389, 1390, 1391], cue="4 funções")
put("c23.lokut", [1392, 1393, 1394])
put("c23.end", [1394])
put("c23.kicca", [1383, 1384], cue="dukkha · origem · caminho · cessação")

# Chapter 24
put("c24.intro", [1395])
put("c24.paccaya", [1396, 1397, 1398], cue="7 · 11 · 21 · 15 · 13 · 4 · 6 maneiras")
put("c24.time", [1399], cue="15 presente · 5 passado · 1 dois · 3")
put("c24.colophon", [1400, 1401, 1402, 1403, 1404, 1405, 1406, 1407], cue="Sumati · Kāverapaṭṭana · Mahāvihāra")
put("c24.wish", [1408, 1409], cue="todos os seres")
put("c24.bless", [1410, 1411, 1412, 1413, 1414, 1415, 1416], cue="Kāverapaṭṭana · Kelāsa · Kaṇhadāsa")
put("c24.end", [1416])


def main() -> int:
    ids = {n[0] for n in NODES}
    for nid, parent, *_ in NODES:
        assert parent is None or parent in ids, (nid, parent)
    for n, (node, _, _) in VERSES.items():
        assert node in ids, (n, node)
    payload = {
        "schemaVersion": 1,
        "work": "abhidhammavatara",
        "status": "chapters 1-24 hand-curated",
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
