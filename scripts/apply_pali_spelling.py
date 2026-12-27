#!/usr/bin/env python3
"""Correct misspelt Pāli terms in the Portuguese and Spanish translations.

Each wrong form below occurs in no Pāli text of the corpus; the right form was
read in the Pāli of the same passage or in the rest of the corpus. Legitimate
variants (ṅ/ṃ, Sanskrit names, compounds formed by the translator) are left alone.
Glosses in parentheses that lost their diacritics take them from the Pāli of the passage.

    python3 scripts/apply_pali_spelling.py            # show the changes
    python3 scripts/apply_pali_spelling.py --apply    # write them
"""
import bisect
import difflib
import json
import re
import sys
import unicodedata
from pathlib import Path

WORKS = Path(__file__).resolve().parents[1] / "data" / "works"

# Wrong form → right form. A word is matched whole, or with an ending when it ends in "*".
SPELLING = {
    "shavaṅga*": "bhavaṅga", "bhuvaṅga*": "bhavaṅga",
    "sakkavādī": "sakavādī", "sakovādī": "sakavādī", "parivādin": "paravādin",
    "ámantā": "āmantā", "brahmajjāla": "brahmajāla", "ghaṭīkāra": "ghaṭikāra",
    "dhyāna*": "jhāna", "kassiṇa*": "kasiṇa", "samsāra": "saṃsāra", "abijñā*": "abhiññā",
    "gotrabhūñāṇa": "gotrabhuñāṇa", "gotrabhūcetanā": "gotrabhucetanā",
    "vipassanūpakkilesa*": "vipassanupakkilesa", "saṅkhārūpekkhāñāṇa": "saṅkhārupekkhāñāṇa",
    "cetosovinibandhā": "cetasovinibandhā", "atītārammaṇatika": "atītārammaṇattika",
    "parittārammaṇatika": "parittārammaṇattika", "ācayagāmitika": "ācayagāmittika",
    "padhānasmim": "padhānasmiṃ", "sahajātappaccaya": "sahajātapaccaya",
    "sahajātappaccayo": "sahajātapaccayo", "sahajātatha": "sahajātattha",
    "ārammaṇupurejāta": "ārammaṇapurejāta", "sahajātadhipati": "sahajātādhipati",
    "paccaṇīya": "paccanīya", "paccaṇīyānuloma": "paccanīyānuloma",
    "mahāsatipaṭṭhána": "mahāsatipaṭṭhāna", "mahāsatipaṭṭhana": "mahāsatipaṭṭhāna",
    "mahasatipaṭṭhāna": "mahāsatipaṭṭhāna", "nijjhāmatanhika": "nijjhāmataṇhika",
    "dūkas": "dukas", "dukās": "dukas", "saṇgher": "anciano", "atirahaṇa": "atiharaṇa",
    "atipātra": "atichatta",
    "cittsahabhū": "cittasahabhū", "cittsahabhuno": "cittasahabhuno",
    "abhijdhādomanassaṃ": "abhijjhādomanassaṃ", "akanitṭhagāmī": "akaniṭṭhagāmī",
    "akanniṭṭha": "akaniṭṭha", "paccuppannañāṇakathā": "paṭuppannañāṇakathā",
    "kāyavacīviññattivenessa": "kāyavacīviññattivasena",
    "nirodhasāmapatti": "nirodhasamāpatti", "āvajjaṃtaṃ": "āvajjantaṃ",
    "pattanumodanā": "pattānumodanā", "lakkhaṇerūpa": "lakkhaṇarūpa",
    "jātirūpamevã": "jātirūpameva", "abhidhammatthavibhāvanī": "abhidhammatthavibhāvinī",
    "abhidhammatthavikāsanī": "abhidhammatthavikāsinī", "kāyapasaāda": "kāyapasāda",
    "ojāṭṭhamaka": "ojaṭṭhamaka", "ṭhitikkhana": "ṭhitikkhaṇa", "ṭhītimatta": "ṭhitimatta",
    "cutūpapātaññāṇa": "cutūpapātañāṇa", "yathākammūpagaññāṇa": "yathākammūpagañāṇa",
    "anāgataṃsaññāṇa": "anāgataṃsañāṇa", "parakkamabhūja": "parakkamabhuja",
    "asaṃkiliṭṭhāsaṃklesikā": "asaṃkiliṭṭhasaṃklesikā", "senīya": "seniya",
    "upaṭhānapaññatti": "upaṭṭhānapaññatti", "padaṭhāna": "padaṭṭhāna",
    "pāṭavatha": "pāṭavattha", "lātabbassa": "lātabbattā", "suññatāvimokkho": "suññatavimokkho",
    "suññatāvimokkha": "suññatavimokkha", "ñāṇampayutta": "ñāṇasampayutta",
    "nīvaraṇampayutta": "nīvaraṇasampayutta", "cakkhussāpātamāgate": "cakkhussāpāthamāgate",
    "upekkhāsahagatadvayeti": "upekkhāsahitadvayeti", "buddhimupetassāti": "vuddhimupetassāti",
    "niyāmattaṃ": "niyamattaṃ", "anāpātagata": "anāpāthagata", "āpātagata": "āpāthagata",
    "tenātīdi": "tenātiādi", "piyaṅgara": "piyaṅkara", "paṭhavīdhātuyā": "pathavīdhātuyā",
    "anavaṭṭhanappasaṅgato": "anavaṭṭhānappasaṅgato", "āhārajatūpa": "āhārajarūpa",
    "bhavābhavam": "bhavābhavaṃ", "ganṭhipada": "gaṇṭhipada", "cetanāttānaṃ": "cetanattānaṃ",
    "appaṇāsamādhi": "appanāsamādhi", "appaṇācittaṃ": "appanācittaṃ", "appaṇācitta": "appanācitta",
    "ruḷhīsaddasene": "ruḷhīsaddavasena", "parikammamānānettha": "parikammamanānettha",
    "rūpadhassaneti": "rūpadassaneti", "udayabbayāñāṇa": "udayabbayañāṇa",
    "muñcitukāmatāñāṇa": "muñcitukamyatāñāṇa", "āvajjaniyaṭṭhānattā": "āvajjaniyaṭhānattā",
    "abbhandaraṃ": "abbhantaraṃ", "pātihāriya": "pāṭihāriya", "cakkavāla": "cakkavāḷa",
    "cūḷadukkhandhasutta": "cūḷadukkhakkhandhasutta", "pavantamāno": "pavattamāno",
    "saṃsāravatta": "saṃsāravaṭṭa", "mahāpakarana": "mahāpakaraṇa",
    "kabaḷīkārahāra": "kabaḷīkārāhāra", "koṇdoñña": "koṇḍañña", "anāramaṇā": "anārammaṇā",
    "anāramaṇassa": "anārammaṇassa", "patippassambhanā": "paṭippassambhanā",
    "patippassambhitattaṃ": "paṭippassambhitattaṃ", "uddessavāra": "uddesavāra",
    "manovijñāṇadhātu": "manoviññāṇadhātu", "kriyamanodhātu": "kiriyamanodhātu",
    "kriyāmanodhātu": "kiriyāmanodhātu", "paṭihaññissative": "paṭihaññissati",
    "gokanṇa": "gokaṇṇa", "kāyaviññātti": "kāyaviññatti", "vacīviññātti": "vacīviññatti",
    "saṃlīyanā": "sallīyanā", "mahāsammatta": "mahāsammata",
    "paṭisantāraniddese": "paṭisanthāraniddese", "kammassakatāññāṇa": "kammassakatāñāṇa",
    "atītāṃsa": "atītaṃsa", "anāgatāṃsa": "anāgataṃsa", "manodvāravajjana": "manodvārāvajjana",
    "dvāravajjana": "dvārāvajjana", "somanasssahagataṃ": "somanassasahagataṃ",
    "diṭṭāsavo": "diṭṭhāsavo", "byāpādokāyagantho": "byāpādo kāyagantho",
    "sīlabbataparāmāsokāyagantho": "sīlabbataparāmāso kāyagantho",
    "idaṃsaccābhinivesokāyagantho": "idaṃsaccābhiniveso kāyagantho",
    "vaṇṇdhātu": "vaṇṇadhātu", "anabhijjhāna": "anabhijjhana", "vipākamma": "vipākadhamma",
    "maggapariyāpannam": "maggapariyāpannaṃ", "acittasabhubhū": "acittasahabhū",
    "pavattirūpa": "pavattarūpa", "atthatohī": "atthato hi", "visapphalā": "visaphalā",
    "kathāmangga": "kathāmagga", "nāññāramaṇantika": "nāññārammaṇantika",
    "manodvārecuti": "manodvāre cuti", "saṅkhārapitaka": "saṅkhārapiṭaka",
    "suttāntikas": "suttantikas", "anānattantat": "anānattanti", "asābhoga": "anābhoga",
    "anārammaṇaññāṇaṃ": "anārammaṇañāṇaṃ", "saccaññāṇa": "saccañāṇa", "kiccaññāṇa": "kiccañāṇa",
    "issariyakāmakāritākathā": "issariyakāmakārikākathā",
    "issariyakāmakāritā": "issariyakāmakārikā", "vacāsaṅkhārā": "vacīsaṅkhārā",
    "anisaṃsadassāvīkathā": "ānisaṃsadassāvīkathā", "nigamanacatukkatā": "niggamanacatukkatā",
    "nānāppakārapaccayatā": "nānappakārapaccayatā",
    "nirantaruppādanasamatthātā": "nirantaruppādanasamatthatā", "itarasāpi": "itarassāpi",
    "sāvasesavesena": "sāvasesavasena", "rūḷhīsaddena": "ruḷhīsaddena",
    "tadāramaṇatāti": "tadārammaṇatāti", "tadāramaṇa": "tadārammaṇa",
    "maggāramaṇattike": "maggārammaṇattike", "āramaṇūpasevana": "ārammaṇūpasevana",
    "paccayasavisabhāgatā": "paccayavisabhāgatā", "paccayapadhāna": "paccayappadhāna",
    "pañhavāravibhaṅga": "pañhāvāravibhaṅga", "puggalovohāro": "puggalavohāro",
    "nevasikkhānāsekkhas": "nevasekkhānāsekkhas", "brāhmīnas": "brāhmanes",
    "karuṇāyiyattaṃ": "karuṇāyitattaṃ", "parijjhāyanaraso": "parinijjhāyanaraso",
    "sahajātahatu": "sahajātahetu", "dviparivaṭṭa": "dveparivaṭṭa", "tālahīrakaka": "tālahīraka",
    "kuteḷitissa": "kuṭelitissa", "vitandavādin": "vitaṇḍavādin",
    "manussārahassēyyaka": "manussarāhasseyyaka", "sāvajjha": "sāvajja",
    "maggahalapaññā": "maggaphalapaññā", "pārikkhatiyaṃ": "pārikkhattiyaṃ",
    "pārikkhatiya": "pārikkhattiya", "anādarariya": "anādariya", "kakkariatā": "kakkaratā",
    "asaddhanā": "asaddahanā", "saccavippaṭikūlena": "saccavippaṭikulena",
    "seyyasukkhaṃ": "seyyasukhaṃ", "passasukkhaṃ": "passasukhaṃ", "middhasukkhaṃ": "middhasukhaṃ",
    "jātipapaccayā": "jātipaccayā", "nānādhātuvinibhoga": "nānādhātuvinibbhoga",
    "khārapaticchaka": "khārāpaṭicchaka", "khārapaṭicchaka": "khārāpaṭicchaka",
    "apūpiko": "āpūpiko", "paṭiccāsamuppādavibhaṅga": "paṭiccasamuppādavibhaṅga",
    "uppajjamaṇa": "uppajjamāna", "asaṃmuyhana": "asammuyhana",
    "dhātuvemattadsonaro": "dhātuvemattadassanato", "mahāmātta": "mahāmatta",
    "sabbasāgāhikavāra": "sabbasaṅgāhikavāra", "tabbhāvatotí": "tabbhāvatoti",
    "tadekadesabhāvatotí": "tadekadesabhāvatoti", "upekkhasambojjhaṅga": "upekkhāsambojjhaṅga",
    "sikkiyamāno": "sikkhiyamāno", "kammaṭṭhānaupāsanassã": "kammaṭṭhānaupāsanassa",
    "sammutivaseṇa": "sammutivasena", "ábhisamācārika": "ābhisamācārika",
    "abyābajjhaparamatāyāya": "abyābajjhaparamatāya", "tāvatiṃsã": "tāvatiṃsa",
    "milābhaya": "miḷābhaya", "bhāvanābhisamayavene": "bhāvanābhisamayavasena",
    "sacchikiriyābhisamayavene": "sacchikiriyābhisamayavasena", "viññáṇenā": "viññāṇena",
    "viññáṇañca": "viññāṇañca", "viññáṇānañca": "viññāṇānañca",
    "viññáṇañcāyatana": "viññāṇañcāyatana", "viññáṇañcāyatanaṃ": "viññāṇañcāyatanaṃ",
    "patisambhidāmagga": "paṭisambhidāmagga", "partirā": "partirá", "sanghārāma": "saṅghārāma",
    "hdayarūpa": "hadayarūpa", "uṇnati": "uṇṇati", "daṭṭhabbatoc": "daṭṭhabbato",
    "dūbā": "dubbā", "dūrvā": "dubbā", "maggābhāvanā": "maggabhāvanā",
    "ubhatovūṭṭhāna": "ubhatovuṭṭhāna", "waṇṇapiṭaka": "vaṇṇapiṭaka", "sotattakī": "sotatthakī",
    "kañjīpura": "kañcīpura", "sanghapāla": "saṅghapāla", "buddhāmitra": "buddhamitta",
    "kankhāvitaraṇī": "kaṅkhāvitaraṇī", "hīnādhimuttivenessa": "hīnādhimuttivasena",
    "paṇītādhimuttivenessa": "paṇītādhimuttivasena", "ápāyikāni": "āpāyikāni",
    "tadaṅgavesena": "tadaṅgavasena", "samaṇācāra": "samaṇacāra", "ukkhopanā": "ukkhepanā",
    "paṭisaṅkhāyāya": "paṭisaṅkhāya", "dhammadhiṭṭhānena": "dhammādhiṭṭhānena",
    "macchiriyaṃ": "macchariyaṃ", "bahuvrīhi": "bahubbīhi", "thāmagatāyāya": "thāmagatāya",
    "rājīvaṭṭa": "rājivaṭṭa", "cittasañatatthāyā": "cittasaññatatthāyā",
    "sūpaṭṭhitabhāvasampādenenāti": "sūpaṭṭhitabhāvasampādanenāti",
    "sūpaṭṭhitabhāvasampādenena": "sūpaṭṭhitabhāvasampādanena", "khāyetīti": "khāyatīti",
    "saṅkāsanāpakāsanā": "saṅkāsanapakāsanā", "arisṭha": "ariṭṭha",
    "paṇṇukadhātukaṃ": "paṇḍukadhātukaṃ", "paṇṇusabhāvaṃ": "paṇḍusabhāvaṃ",
    "yavanaghaṭa": "ravaṇaghaṭa", "periyuṭṭhānena": "pariyuṭṭhānena", "kodhānāyaṃ": "kodhanāyaṃ",
    "vippajahityā": "vippajahitvā", "viññatarūpa": "viññātarūpa",
    "sañjānanakkhaṇa": "sañjānanalakkhaṇa", "tethābhāvapaccupaṭṭhānā": "tathābhāvapaccupaṭṭhānā",
    "samūhaghanavinibbhogadassatena": "samūhaghanavinibbhogadassanena",
    "saṅyogaṭṭho": "saṃyogaṭṭho", "aṇnda": "aṇḍa", "itavesaṃ": "itaresaṃ",
    "itāresaṃ": "itaresaṃ", "bālapandita": "bālapaṇḍita",
    "vcanicchantarabhāva": "vacanicchantarabhāva", "ucchedodiṭṭhi": "ucchedadiṭṭhi",
    "ithaṃ": "itthaṃ", "kāmupádána": "kāmupādāna", "nevassekkhānāsekkha": "nevasekkhānāsekkha",
    "ekovokāra": "ekavokāra", "etamathaṃ": "etamatthaṃ", "jātidharma": "jātidhamma",
    "samiñcanaṃ": "samiñjanaṃ", "dukkalakkhaṇa": "dukkhalakkhaṇa", "dhuvābhāva": "dhuvabhāva",
    "ñāṇaloko": "ñāṇāloko", "bāmbues": "bambúes", "bujjanakasattassāti": "bujjhanakasattassāti",
    "maṇandūkakaṇṭako": "maṇḍūkakaṇṭako", "nītatha": "nītattha",
    "sudhakhandhavāra": "suddhakhandhavāra", "pūccas": "pucchās", "pugalokāsa": "puggalokāsa",
    "saṅkhepenezvā": "saṅkhepenevā", "tahṇā": "taṇhā", "upādinnakammaja": "upādinnakakammaja",
    "sanniṭṭāna": "sanniṭṭhāna", "cittsahabhuno": "cittasahabhuno", "patiloma": "paṭiloma",
    "vikkhambhanavesena": "vikkhambhanavasena", "samucchedavesena": "samucchedavasena",
    "avinibboga": "avinibbhoga", "avinimbhoga": "avinibbhoga", "sotapatti": "sotāpatti",
    "nirodhasamapatti": "nirodhasamāpatti", "pravatti": "pavatti", "puggelena": "puggalena",
    "gabhaseyyaka": "gabbhaseyyaka", "sahajata": "sahajāta", "samvega": "saṃvega",
    "dhutanga": "dhutaṅga", "dhutangas": "dhutaṅgas", "thitikkhana": "ṭhitikkhaṇa",
    "upadaduka": "upādāduka", "upada": "upādā",
    "vinayatthakatha": "vinayaṭṭhakathā",
}
# Verbs invented from the noun "parinibbāna", and slips read in the same passages.
PHRASES = {
    "pt": [("'Parinibbānará pelo elemento", "'Atingirá o parinibbāna pelo elemento"),
           ("'parinibbānará por meio", "'atingirá o parinibbāna por meio")],
    "es": [("se parinibbānarán", "alcanzarán el parinibbāna"), ("parinibbānarán", "alcanzarán el parinibbāna"),
           ("debe parinibbānar ", "debe alcanzar el parinibbāna "),
           ('"ravaṇaghaṭa" (vasija jónica)', '"ravaṇaghaṭa"'), ("los jhānas (jhānas)", "los jhānas")],
}

WORD = re.compile(r"[^\W\d_]+")
TAG = re.compile(r"<[^>]+>")
WHOLE = {k: v for k, v in SPELLING.items() if not k.endswith("*")}
PREFIX = {k[:-1]: v for k, v in SPELLING.items() if k.endswith("*")}


def fix_word(match: re.Match) -> str:
    word = match.group(0)
    low = word.lower()
    right = WHOLE.get(low)
    if right is None:
        wrong = next((p for p in PREFIX if low.startswith(p)), None)
        if wrong is None:
            return word
        right = PREFIX[wrong] + word[len(wrong):]
    return right[0].upper() + right[1:] if word[0].isupper() else right


def fold(word: str) -> str:
    """The word without its diacritics, letter for letter."""
    return "".join(unicodedata.normalize("NFD", c)[0] for c in word.lower())


def is_attested(word: str, known: list) -> bool:
    """Whether a sorted list of known words has the word or one that begins with it."""
    i = bisect.bisect_left(known, word)
    return i < len(known) and known[i].startswith(word)


def restore_diacritics(text: str, pali: str, known: list) -> str:
    """Give a Pāli gloss in parentheses the diacritics it has in the Pāli of the passage.

    Only a word that begins no word of a Pāli text or of a translation outside parentheses
    is a candidate, and only when the passage has exactly one reading for it.
    """
    source = {w.lower() for w in WORD.findall(pali)}

    def fix(match: re.Match) -> str:
        word = match.group(0)
        if len(word) < 5 or not word.isascii() or is_attested(word.lower(), known):
            return word
        plain = fold(word)
        # The last letter stays: the gloss gives the stem (dhamma), the passage an inflected form (dhammā).
        found = {w[:len(word) - 1] + word[-1].lower() for w in source
                 if len(w) - len(word) <= 3 and fold(w).startswith(plain)}
        if len(found) != 1:
            return word
        right = found.pop()
        return right[0].upper() + right[1:] if word[0].isupper() else right

    return re.sub(r"\([^()]*\)", lambda m: WORD.sub(fix, m.group(0)), text)


def known_words() -> list:
    known = set()
    for path in WORKS.glob("*/*.json"):
        if path.name == "index.json":
            continue
        for seg in json.loads(path.read_text(encoding="utf-8")):
            known.update(w.lower() for w in WORD.findall(TAG.sub("", seg.get("pali") or "")))
            for lang in ("en", "pt", "es"):
                text = TAG.sub("", seg.get(lang) or "")
                known.update(w.lower() for w in WORD.findall(re.sub(r"\([^()]*\)", "", text)))
    return sorted(known)


def correct(text: str, lang: str, pali: str = "", known: list = ()) -> str:
    text = WORD.sub(fix_word, text)
    text = restore_diacritics(text, TAG.sub("", pali), known)
    for wrong, right in PHRASES[lang]:
        text = text.replace(wrong, right)
    return text


def dump_like(raw: str, before, after) -> str:
    """Serialize `after` in the layout `raw` has, so that only the texts change."""
    styles = ({"indent": 2}, {"indent": 1}, {"separators": (",", ":")}, {})
    style = next(s for s in styles if json.dumps(before, ensure_ascii=False, **s) == raw.rstrip())
    return json.dumps(after, ensure_ascii=False, **style) + raw[len(raw.rstrip()):]


def writing_requested() -> bool:
    """Whether the command line has --apply; anything else on it is refused."""
    unknown = [arg for arg in sys.argv[1:] if arg != "--apply"]
    if unknown:
        sys.exit(f"Unknown option: {' '.join(unknown)}\nUsage: {Path(sys.argv[0]).name} [--apply]")
    return "--apply" in sys.argv


def run_over_corpus(change, write: bool) -> int:
    """Apply `change(text, lang, segment)` to every PT and ES text of the works; print or write."""
    total = 0
    for path in sorted(WORKS.glob("*/*.json")):
        if path.name == "index.json":  # the contents of a work, not text
            continue
        raw = path.read_text(encoding="utf-8")
        before, after = json.loads(raw), json.loads(raw)
        changed = 0
        for seg in after:
            for lang in ("pt", "es"):
                old = seg.get(lang) or ""
                new = change(old, lang, seg)
                if new == old:
                    continue
                seg[lang] = new
                changed += 1
                if not write:
                    a, b = old.split(" "), new.split(" ")
                    for op, i, j, k, m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
                        if op != "equal":
                            print(f"{path.parent.name}/{path.name} {seg['id']} {lang}: "
                                  f"{' '.join(a[max(0, i - 4):i])} [{' '.join(a[i:j])} → {' '.join(b[k:m])}] "
                                  f"{' '.join(a[j:j + 3])}".replace("\n", " "))
        total += changed
        if write and changed:
            path.write_text(dump_like(raw, before, after), encoding="utf-8")
    print(f"{total} segments {'corrected' if write else 'to correct'}")
    return 0


if __name__ == "__main__":
    write = writing_requested()
    words = known_words()
    sys.exit(run_over_corpus(lambda text, lang, seg: correct(text, lang, seg.get("pali") or "", words), write))
