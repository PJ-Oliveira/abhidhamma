"""Rules and refusals of the generators of study data, on small inputs."""
import copy

import pytest

VERSES = "data/srs/abhidhammavatara_verses.json"
WORDS = "data/srs/abhidhammavatara_words.json"
SYNONYMS = "data/srs/abhidhammavatara_synonyms.json"
HINTS = "data/srs/abhidhammavatara_hints.json"


# --- build_abhidhamma_srs.py -----------------------------------------------------------------------------------

@pytest.fixture
def deck(project):
    """The real deck, to be damaged by each test."""
    script = project.load("build_abhidhamma_srs")
    chapters = [m.CHAPTER_META for m in script.MODULES]
    cards = [c for m in script.MODULES for c in m.build_cards()]
    return script, chapters, copy.deepcopy(cards)


def first(cards, **wanted):
    return next(c for c in cards if all(c.get(k) == v for k, v in wanted.items()))


def test_the_real_deck_is_valid(deck):
    script, chapters, cards = deck
    script.validate_dataset(chapters, cards)


@pytest.mark.parametrize("damage, message", [
    (lambda ch, cards: ch.reverse(), "not sequential"),
    (lambda ch, cards: cards.append(cards[0]), "Duplicate card ID"),
    (lambda ch, cards: cards[0].update(prompt="text"), "prompt must be dict"),
    (lambda ch, cards: cards[0]["answer"].update(es=" "), "answer.es missing or empty"),
    (lambda ch, cards: cards[0]["answer"].update(en="a mente não surge"), "Portuguese leak in EN"),
    (lambda ch, cards: cards[0].update(requires=["nothing"]), "Missing prerequisite"),
    (lambda ch, cards: cards[0].update(requires=[cards[-1]["id"]]), "in later chapter"),
    (lambda ch, cards: cards[0].update(requires=[cards[0]["id"]]), "Cycle detected"),
])
def test_a_damaged_deck_is_refused(deck, damage, message):
    script, chapters, cards = deck
    chapters = list(chapters)
    damage(chapters, cards)
    with pytest.raises(ValueError, match=message):
        script.validate_dataset(chapters, cards)


def test_structure_notes_do_not_touch_other_cards(project):
    from srs_chapters import extra_memory_cards as extra
    assert extra._citta_math(200)["en"].startswith("89 = 54")
    cards = [{"id": "c1.citta_01", "mathStructure": "mine"}, {"id": "c1.citta_02", "axis": "recitation"}, {"id": "other"}]
    before = copy.deepcopy(cards)
    extra.attach_math_structures(cards)
    assert cards == before


# --- build_verse_bank.py ---------------------------------------------------------------------------------------

def test_verse_bank(project):
    row = lambda rend, pali="", num=None: {"rend": rend, "paranum": num, "pali": pali, "pt": f"<i>{pali}</i>", "en": "", "es": None}
    project.write("data/srs/abhidhammavatara_dataset.json",
                  {"chapters": [{"chapter": 1, "verseRange": "vv. 2–3"}, {"chapter": 2, "verseRange": "vv. 5–6"}]})
    project.write("data/works/abhidhammavatara/mula__0.json", [
        row("gatha", "before any number"), row("hangnum", num="1"), row("gatha", "a"),
        row("hangnum", num="2"), row("gatha", "<p>b</p> <p>c</p>"), row("gatha", "d"), row("bodytext", "prose"),
        row("hangnum", num="x"),
    ])
    project.write("data/works/abhidhammavatara/mula__10.json", [row("hangnum", num="9"), row("gatha", "f"), row("hangnum", num="1"), row("gatha", "other work")])
    project.write("data/works/abhidhammavatara/mula__2.json", [row("hangnum", num="4"), row("gatha", "e")])
    assert project.run("build_verse_bank")[0] == 0
    verses = project.read(VERSES)["verses"]
    # verse 4 is between two chapters and verse 9 is after the last one: both go to the last chapter
    assert [(v["n"], v["c"], v["p"]) for v in verses] == [(1, 0, ["a"]), (2, 1, ["b", "c", "d"]), (4, 2, ["e"]), (9, 2, ["f"])]
    assert verses[1]["t"] == {"pt": "b c d", "en": "", "es": ""}


def test_verse_bank_without_a_second_work(project):
    project.write("data/srs/abhidhammavatara_dataset.json", {"chapters": [{"chapter": 1, "verseRange": "1–2"}]})
    project.write("data/works/abhidhammavatara/mula__0.json", [{"rend": "hangnum", "paranum": "1"}])
    project.run("build_verse_bank")
    assert project.read(VERSES)["count"] == 1


# --- build_avatara_synonyms.py ---------------------------------------------------------------------------------

def test_synonyms(project):
    project.write(VERSES, {"verses": [{"p": ["cittaṃ rūpaṃ"]}, {"lines": ["mano"]}]})
    project.write(WORDS, {"forms": {"cittaṃ": ["Mente"]}})
    table = project.write("scripts/avatara_synonyms_pt.tsv", "# comment\n\ncittaṃ\tconsciência | espírito\n")
    project.write("scripts/avatara_synonyms_en.tsv", "mano\tmind | intellect | thought\n")
    code, printed = project.run("build_avatara_synonyms", "--report")
    assert code == 0 and "pt: 1/3 words (33.3%)" in printed and "es: 0/3" in printed
    built = project.read(SYNONYMS)
    assert built == {"schemaVersion": 1, "pt": {"cittaṃ": ["consciência", "espírito"]}, "en": {"mano": ["mind", "intellect", "thought"]}}

    table.write_text("no tab\nabsent\ta | b\nrūpaṃ\ta\nrūpaṃ\ta | \nrūpaṃ\ta | A\ncittaṃ\tmente | b\nmano\ta | b\nmano\ta | b\n", "utf-8")
    project.write("scripts/avatara_synonyms_xx.tsv", "")
    code, printed = project.run("build_avatara_synonyms")
    assert code == 1 and "8 problem(s); nothing written" in printed
    for message in ("missing TAB", "not a word in the verses", "needs 2 or 3", "empty synonym", "repeats a synonym",
                    "repeats the verse gloss", "listed twice", "unknown language 'xx'"):
        assert message in printed
    assert project.read(SYNONYMS) == built


# --- build_avatara_hints.py and build_avatara_wordgloss.py -----------------------------------------------------

def sense(en, pt="pt", es="es", pos="m."):
    return {"en": en, "pt": pt, "es": es, "pos": pos}


ENTRIES = {
    "kamala": [sense("(gram) suffix"), sense("lotus; flower", "lótus; flor", "loto; flor")],
    "taru": [sense("tree", "árvore", "árbol")],
    "puppha": [sense("bloom", "florada", "floración")],
    "vana": [sense("a gloss that is far too long to be shown as a short hint")],
    "ca": [sense("and", "e", "y", "ind.")],
    "eva": [sense("only", "só", "sólo", "ind.")],
    "ka": [sense("who", "quem", "quién", "pron.")],
    "citta": [sense("mind")],
    "mahanta": [sense("a very large thing for sure", "x" * 30, "y")],
}
FORMS = {"kamalaṃ": "kamala", "tarupupphaṃ": "taru+puppha", "caeva": "ca+eva", "taruka": "taru+ka", "vanataru": "vana+taru",
         "bigone": "mahanta+taru", "tarueva": "taru+eva", "ghost": "ghost+taru", "vanaṃ": "vana", "vanamahā": "taru+vaṇṇa"}


@pytest.fixture
def words(project):
    project.write("data/dictionary/pali_core.json", {"entries": [{"h": h, "senses": s} for h, s in ENTRIES.items()], "forms": FORMS})
    project.write("scripts/avatara_hint_overrides.json", {
        "_note": "x", "puppha": {"pt": "flor", "en": "flower", "es": "flor"},
        "_words": {"never": None, "taruṃ": None, "special": {"pt": "p", "en": "e", "es": "s"}, "kamalāni": {"pt": "lótus", "en": "lotuses", "es": "lotos"}},
    })
    return project


def test_glosses_come_only_from_reliable_senses(words):
    resolver = words.load("build_avatara_hints").Resolver()
    en = lambda lemma, **more: (resolver.gloss_of(lemma, **more) or {}).get("en")
    assert en("kamala") == "lotus"
    assert en("puppha") == "flower"                      # reviewed
    assert en("taru+puppha") == "tree + flower"
    assert en("taru+eva") == "tree"                      # one content part and a particle
    assert en("taru+ka") == "tree"                       # -ka is too short to be a content part
    assert en("ca+eva") is None and en("taru+vana") is None and en("mahanta+mahanta") is None
    assert en("vana") is None and en("missing") is None
    assert en("ca") is None and en("ca", function_words=True) == "and"
    assert [resolver.lemma_of(w) for w in ("Kamalaṃ", "kamalati", "tarusmiṃ", "ghost", "carati")] == ["kamala", "kamala", None, None, None]


def test_hints(words, capsys):
    many = [{"n": 100 + i, "c": 1, "p": ["x eva"]} for i in range(301)]
    words.write(VERSES, {"verses": [
        {"n": 1, "c": 0, "p": ["x kamalaṃ special unknown"]},
        {"n": 2, "c": 1, "p": ["kamalaṃ Kamalaṃ kamalaṃ taruṃ never special vanaṃ zzz cittaṃ tarupupphaṃ"]},
        {"n": 3, "c": 1, "p": ["x kamalaṃ kamalāni kamalaṃ kamalaṃ tarupupphaṃ special", "x special"]},
        {"n": 4, "c": 1, "p": ["x"]}, *many,
    ]})
    words.write("data/srs/abhidhammavatara_hints_en.json", {"verses": [{"n": 1, "hints": [
        {"line": 0, "word": "kamalaṃ", "gloss": "lotus!"}, {"line": 0, "word": "special", "gloss": "x"},
        {"line": 0, "word": "samāsena", "gloss": "in brief"}, {"line": 0, "word": "unknown", "gloss": "?"},
    ]}]})
    code, printed = words.run("build_avatara_hints")
    assert code == 0 and "no pt/es gloss for curated word unknown (verse 1)" in printed
    built = {v["n"]: v["hints"] for v in words.read(HINTS)["verses"]}
    assert built[1] == [
        {"line": 0, "word": "kamalaṃ", "gloss": {"en": "lotus!", "pt": "lótus", "es": "loto"}},
        {"line": 0, "word": "special", "gloss": {"pt": "p", "en": "e", "es": "s"}},
        {"line": 0, "word": "samāsena", "gloss": {"en": "in brief", "pt": "resumidamente", "es": "brevemente"}},
    ]
    assert [h["word"] for h in built[2]] == ["kamalaṃ"]     # one of four; the first word of the line gets none
    assert [h["word"] for h in built[3]] == ["kamalaṃ", "tarupupphaṃ"]  # most frequent first, one for each lemma
    assert built[4] == []


def test_hints_of_an_empty_bank(words):
    words.write(VERSES, {"verses": []})
    code, printed = words.run("build_avatara_hints")
    assert code == 0 and "hint share" not in printed and words.read(HINTS)["quality"]["minHintShare"] == 0


def test_word_meanings(words):
    words.write("scripts/avatara_wordgloss_overrides.json", {"_note": "x", "special": ["p", "e", "s"]})
    words.write(VERSES, {"verses": [{"n": 1, "c": 1, "p": ["special kamalaṃ kamalaṃ cittaṃ"]}, {"n": 2, "c": 0, "p": ["zzz tarupupphaṃ vanaṃ"]}]})
    words.load("build_avatara_hints")
    code, printed = words.run("build_avatara_wordgloss")
    assert code == 0, printed
    assert words.read(WORDS)["forms"] == {
        "cittaṃ": ["citta", "citta", "citta", "t"], "kamalaṃ": ["lótus", "lotus", "loto", "d"], "special": ["p", "e", "s", "r"]}
    words.write(VERSES, {"verses": [{"n": 7, "c": 1, "p": ["zzz"]}]})
    code, printed = words.run("build_avatara_wordgloss")
    assert code == 1 and "v7: zzz" in printed


# --- build_abhidhammavatara_dataset.py -------------------------------------------------------------------------

def seg(sid, rend="bodytext", pali="cittaṃ cetasikaṃ rūpaṃ nibbānanti niruttaro anekākārasampannaṃ", **more):
    return {"id": sid, "rend": rend, "pali": pali, "pt": f"pt{sid}", "en": f"en{sid}", "es": f"es{sid}", **more}


def test_dataset_with_few_sources(project):
    script = project.load("build_abhidhammavatara_dataset")
    ends = {c["chapter"]: c["mulaSegStart"] for c in script.CHAPTERS_META}
    # one prose segment for each chapter and no commentary at all
    mula = {sid: seg(sid) for sid in ends.values()}
    units, cards, forge = script.build_units_and_cards(mula, {})
    assert len(units) == 72 and len(cards) == 96 and len(forge) == 24
    assert not any("puranaExcerpt" in u or "abhinavaExcerpt" in u for u in units)
    assert all("tikaSegId" not in g and g["tikaOptions"][g["correctTikaIndex"]]["en"].startswith("Ṭīkā exegesis") for g in forge)
    assert not any("puranaGloss" in c or "abhinavaNote" in c for c in cards)

    # two verses and one or two commentary segments
    chapter = script.CHAPTERS_META[0]
    start = chapter["mulaSegStart"]
    verses = {start: seg(start, "gatha1"), start + 1: seg(start + 1, "gatha2")}
    tika = {chapter["puranaSegStart"]: seg(chapter["puranaSegStart"]), chapter["abhinavaSegStart"]: seg(chapter["abhinavaSegStart"]),
            chapter["abhinavaSegStart"] + 1: seg(chapter["abhinavaSegStart"] + 1)}
    forge = script.build_gatha_forge_for_chapter(chapter, verses, tika)
    assert [g["mulaSegId"] for g in forge] == [start, start + 1] and all("tikaSegId" in g for g in forge)


def test_dataset_helpers(project):
    script = project.load("build_abhidhammavatara_dataset")
    assert script.strip_html("") == "" and script.strip_html("<p>a</p> <p>b</p><br/>c") == "a\nb\nc"
    assert script.trim_text("one two, three", 9) == "one two…"
    assert script.pick_three_positions([]) == [] and script.pick_three_positions([1]) == [1, 1, 1]
    assert script.pick_three_positions([1, 2]) == [1, 2, 2] and script.pick_three_positions([1, 2, 3, 4]) == [1, 3, 4]
    assert script.extract_pali_tokens("cittaṃ ca cittaṃ rūpaṃ") == ["cittaṃ", "rūpaṃ"]
    rows = {1: seg(1, pt=""), 2: seg(2, pali="x"), 3: seg(3, "gatha1"), 4: seg(4)}
    assert [s["id"] for s in script.pick_segments(rows, 1, 9, ("bodytext",))] == [4]


def test_dataset_reads_only_the_first_work(project):
    script = project.load("build_abhidhammavatara_dataset")
    folder = "data/works/abhidhammavatara"
    for n in range(4):
        project.write(f"{folder}/mula__{n}.json", [seg(n), seg(4000 + n), seg(None)])
    for n in range(3):
        project.write(f"{folder}/tika__{n}.json", [seg(n), seg("x")])
    mula, tika = script.load_corpus()
    assert (sorted(mula), sorted(tika)) == ([0, 1, 2, 3], [0, 1, 2])


# --- repair_corpus_2026_12.py ----------------------------------------------------------------------------------

def test_repair_rules(project):
    script = project.load("repair_corpus_2026_12")
    contemporary = lambda text: script.fix_contemporary("the-buddhas-path", text)
    assert contemporary("pat.t.hāna sam. n.ga sa~n~nā ~nān.a a~n~nātar vis~ n ~nān.a") == "paṭṭhāna sam. ṅga saññā ñāṇa aññātar visññāṇa"
    assert contemporary("www.dhamma.net") == "www.dhamma.net"
    assert script.fix_contemporary("dhamma-now", "saṁkhāra t.ha") == "saṃkhāra t.ha"

    es = lambda pali, text: script.fix_es("w", pali, text)
    assert es("doso", "El odio surge; del odio y al odio") == "La aversión surge; de la aversión y a la aversión"
    assert es("doso", "con odio, odio") == "con aversión, aversión"
    for unsafe in ("el odio malo", "el odio es malo", "todo el odio surge", "aquel odio surge", "el gran odio surge", "el no-odio surge"):
        assert es("doso", unsafe) == unsafe
    assert es("doso", "gran odio y no-odio") == "gran aversión y no-aversión"
    assert es("moho", "avidez y engaño") == "avidez e ilusión"
    assert es("māyā moho", "engaño") == "engaño"
    assert es("moho", "u odio") == "u odio" and es("dosa", "u odio") == "o aversión"
    assert es("lobho", "Codicia") == "Avidez" and es("lobho rāgo", "codicia") == "codicia"
    assert es("", "un deflamento; los defilamentos") == "una kilesa; las kilesas"
    pt = lambda pali, text: script.fix_pt("w", pali, text)
    assert pt("doso", "o ódio surge") == "a aversão surge" and pt("lobho", "ganância") == "avidez"

    assert script.apply_edits("abc", [["a", "x", 0], ["c", "y", 2]]) == "xby"
    assert script.apply_edits("xby", [["a", "x", 0]]) == "xby"
    seg_ = {"pali": "Jhana", "pt": "O jhana e os jhanas", "en": None, "es": ""}
    script.fix_segment("w", seg_)
    assert seg_ == {"pali": "Jhana", "pt": "O jhāna e os jhānas", "en": None, "es": ""}


def book(sid, rend, text, **more):
    return {"id": sid, "rend": rend, "pali": text, "en": text, "pt": text, "es": text, **more}


def test_repair_headings(project):
    script = project.load("repair_corpus_2026_12")
    run = lambda work, segs, toc=(), titles=None: [(s["id"], s["rend"], s["pali"]) for s in script.repair_headings(work, segs, set(toc), titles or {})]
    long = "Roots " + "x" * 100
    assert run("w", [
        book(1, "chapter", "Preface 1", es=""), book(2, "subhead", "ROOTS"), book(3, "subhead", "ROOTS"), book(4, "bodytext", "12 CHAPTER 2. ROOTS"),
        book(5, "bodytext", long), book(6, "bodytext", "text"),
    ], toc=[1, 5]) == [(1, "chapter", "Preface"), (2, "subhead", "ROOTS"), (5, "bodytext", long), (6, "bodytext", "text")]
    physical = run(script.PHYSICAL, [book(1, "subhead", "129 GLOSSARY"), book(2, "subhead", "1 What is rūpa?"), book(3, "subhead", "130 GLOSSARY")])
    assert physical == [(1, "subhead", "Glossary"), (2, "bodytext", "1 What is rūpa?")]
    titled = script.repair_headings("w", [book(1, "chapter", "Chapter 1"), book(2, "bodytext", "Roots are many"), book(3, "bodytext", "x")], {1}, {"1": {"en": "Roots", "pt": "Raízes"}})
    assert [s["en"] for s in titled] == ["Chapter 1: Roots", "are many", "x"] and titled[1]["pt"] == "Roots are many"


def test_repair_writes_the_corpus_and_its_contents_lists(project):
    script = project.load("repair_corpus_2026_12")
    printed_book, modern = "the-buddhas-path", "dhamma-now"
    chapters = [
        [book(1, "book", "The Buddha's Path"), book(2, "chapter", "Chapter 1", pt="Capítulo 1", es="Capítulo 1"), book(3, "subhead", "Citta"), book(4, "bodytext", "old wrong jhana"), book(5, "bodytext", "5 id.")],
        [book(6, "chapter", "Mind"), book(7, "bodytext", "Glossary of terms " + "x" * 90)],
    ]
    files = ["texto__0.json", "texto__1.json"]
    toc = [{"id": 1, "rend": "book", "text": "The Buddha's Path", "chunk": 0}, {"id": 2, "rend": "chapter", "text": "Chapter 1: Citta", "chunk": 0}, {"id": 60, "rend": "chapter", "text": "Chapter 2: Mind", "chunk": 0},
           {"id": 7, "rend": "chapter", "text": "Glossary", "chunk": 1}, {"id": 99, "rend": "chapter", "text": "Gone", "chunk": 1}]
    works = [{"id": w, "title": w, "parts": {"texto": {"files": files, "toc": copy.deepcopy(toc)}}} for w in sorted(script.CONTEMPORARY)]
    works[0]["languages"] = ["en"]
    for work in works:
        for name, chunk in zip(files, chapters):
            project.write(f"data/works/{work['id']}/{name}", chunk)
        project.write(f"data/works/{work['id']}/index.json", copy.deepcopy(work) | {"parts": {"texto": {"toc": [{"id": 3, "note": "kept"}]}}})
    project.write("data/manifest.json", {"groups": {"abhidhamma": [], "comentarios": works}})
    name = f"{printed_book}/texto__0"
    project.write("scripts/corpus_repairs_2026_12.json", {
        "edits": {name: {"4": {"en": [["wrong", "right", 4]]}}}, "set": {name: {"5": {"pt": "tradução", "es": "x"}, "4": {"pt": "ignored"}}},
        "phrases": {name: {"4": {"en": [["old", "new"]]}}}, "titles": {}, "toc": {printed_book: {"60": 6}},
    })
    code, printed = project.run("repair_corpus_2026_12", "--check")
    assert code == 1 and "would change" in printed
    assert project.read(f"data/works/{name}.json")[3]["en"] == "old wrong jhana"

    assert project.run("repair_corpus_2026_12")[0] == 0
    fixed = project.read(f"data/works/{name}.json")
    assert (fixed[3]["en"], fixed[3]["pt"], fixed[4]["pt"]) == ("new right jhana", "old wrong jhāna", "tradução")
    entry = next(w for w in project.read("data/manifest.json")["groups"]["comentarios"] if w["id"] == printed_book)
    part = entry["parts"]["texto"]
    assert entry["languages"] == ["en", "pt", "es"] and part["chunkStarts"] == [1, 6] and part["count"] == 7
    assert [(e["id"], e["chunk"], e["pt"]) for e in part["toc"]] == [
        (1, 0, "The Buddha's Path"), (2, 0, "Capítulo 1: Citta"), (6, 1, "Capítulo 2: Mind"), (7, 1, "Capítulo 9: Glossário de termos pāli")]
    index = project.read(f"data/works/{printed_book}/index.json")["parts"]["texto"]["toc"]
    assert index[1] == {"id": 3, "note": "kept", "rend": "subhead", "text": "Citta"}
    assert [e["text"] for e in part["toc"]][2] == "Chapter 2: Mind"

    def files():
        return {p: p.stat().st_mtime_ns for p in (project.root / "data").rglob("*.json")}

    before = files()
    assert project.run("repair_corpus_2026_12", "--check")[0] == 0
    project.run("repair_corpus_2026_12")
    assert files() == before  # the second run writes nothing


@pytest.mark.parametrize("script", ["avatara_skeleton_source", "build_avatara_synonyms", "build_avatara_wordgloss", "build_search_index",
                                    "build_verse_bank", "preparar_deploy", "extract_data", "integrate_books", "audit_commentaries"])
def test_importing_a_script_does_nothing(project, script):
    project.load("build_avatara_hints")
    project.load(script)
    assert not list((project.root / "data").iterdir())
