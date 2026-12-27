"""The Portuguese and Spanish texts keep the language rules of docs/05_philological_corrections_en.md.

The three correction scripts double as checkers: run again on the published texts, they must find nothing.
"""
import json

import pytest

POLICIES = ["apply_pali_spelling", "apply_repeated_terms", "apply_term_agreement"]


@pytest.mark.parametrize("script", POLICIES)
def test_the_published_texts_need_no_correction(project, script):
    project.link("data/works")
    project.load("apply_pali_spelling")
    code, printed = project.run(script)
    assert code == 0
    assert printed.strip() == printed.strip().splitlines()[-1], printed[:2000]
    assert printed.startswith("0 segments")


def work(project, segments, slug="patthana", indent=2):
    text = json.dumps(segments, ensure_ascii=False, indent=indent) + "\n"
    project.write(f"data/works/{slug}/index.json", [{"title": {"es": "todos las realidades"}}])
    project.write(f"data/works/{slug}/texto.json", text)


def corrected(project, script, slug="patthana"):
    """Runs the script without and with --apply; returns the segments it wrote."""
    path = f"data/works/{slug}/texto.json"
    before = (project.root / path).read_text("utf-8")
    project.load("apply_pali_spelling")
    printed = project.run(script)[1]
    assert (project.root / path).read_text("utf-8") == before, "without --apply nothing is written"
    assert not printed.startswith("0 segments")
    assert project.run(script, "--apply")[0] == 0
    assert project.run(script)[1].startswith("0 segments"), "a second run finds nothing"
    return project.read(path)


def test_pali_spelling(project):
    work(project, [
        {"id": 1, "pali": "Bhavaṅgaṃ sīlakkhandhassa <b>dhammā</b>", "en": "x",
         "pt": "O Shavaṅga e os shavaṅgas (silakkhandha)", "es": "Se parinibbānarán (Silakkhandha, dhammā, padaṃ, desconocida)"},
        {"id": 2, "pali": "saṅgahitaṃ saṅgāhitaṃ", "en": None, "pt": "(sangahita)", "es": "padaṭhāna"},
    ], indent=1)
    first, second = corrected(project, "apply_pali_spelling")
    assert first["pt"] == "O Bhavaṅga e os bhavaṅgas (sīlakkhandha)"
    assert first["es"] == "Se parinibbānarán (Sīlakkhandha, dhammā, padaṃ, desconocida)".replace(
        "Se parinibbānarán", "Se alcanzarán el parinibbāna")
    assert second["pt"] == "(sangahita)", "two readings in the passage: the gloss is left alone"
    assert second["es"] == "padaṭṭhāna"
    assert '\n {\n  "id": 1' in (project.root / "data/works/patthana/texto.json").read_text("utf-8")


def test_repeated_terms_in_the_canon_and_in_a_modern_book(project):
    text = {"pt": "kusala (kusala); paññā, paññā, é essencial; dukkha, dukkha, e", "es": "x"}
    work(project, [{"id": 1, **text}])
    assert corrected(project, "apply_repeated_terms")[0]["pt"] == "kusala; paññā, paññā, é essencial; dukkha, dukkha, e"
    work(project, [{"id": 740, "pt": "— kilesas", "es": "— kilesas"}, {"id": 741, **text}], "abhidhamma-in-daily-life")
    project.write("data/works/abhidhamma-in-daily-life/texto__0.json",
                  project.read("data/works/abhidhamma-in-daily-life/texto.json"))
    segments = corrected(project, "apply_repeated_terms", "abhidhamma-in-daily-life")
    assert segments[1]["pt"] == "kusala; paññā é essencial; dukkha, e"
    glossary = project.read("data/works/abhidhamma-in-daily-life/texto__0.json")[0]
    assert (glossary["pt"], glossary["es"]) == ("— impureza mental", "— impureza mental")


@pytest.mark.parametrize("lang, wrong, right", [
    ("es", "Un citta disociada; los cittas pasadas, futuras y mundanas", "Un citta disociado; los cittas pasados, futuros y mundanos"),
    ("es", "el citta receptora y los cittas productoras", "el citta receptor y los cittas productores"),
    ("es", "el citta mental auditiva", "el citta mental auditivo"),
    ("es", "Todas los cittas de esa mismo citta", "Todos los cittas de ese mismo citta"),
    ("es", "La otra citta y ninguna otra citta", "El otro citta y ningún otro citta"),
    ("es", "el citta está asociada con", "el citta está asociado con"),
    ("es", "la materia surgida por el citta es mencionada", None),
    ("es", "la paññā del primer jhāna acompañada de pīti", None),
    ("pt", "o citta funcional indeterminada", "o citta funcional indeterminado"),
    ("pt", "habituado a javanas, as javanas", "habituado a javanas, os javanas"),
    ("pt", "um citta especialmente envergonhada", "um citta especialmente envergonhado"),
])
def test_agreement(project, lang, wrong, right):
    project.load("apply_pali_spelling")
    agree = project.load("apply_term_agreement").agree
    assert agree(wrong, lang) == (right or wrong)
    assert agree(right or wrong, lang) == (right or wrong)


@pytest.mark.parametrize("script", [*POLICIES, "repair_corpus_2026_12"])
def test_a_mistyped_option_never_writes(project, script):
    work(project, [{"id": 1, "pt": "o shavaṅga, os cittas associadas, kusala (kusala)", "es": ""}])
    project.load("apply_pali_spelling")
    project.load("apply_repeated_terms")
    before = project.read("data/works/patthana/texto.json")
    code, _ = project.run(script, "--aply")
    assert code.startswith("Unknown option: --aply")
    assert project.read("data/works/patthana/texto.json") == before


def test_agreement_script(project):
    work(project, [{"id": 1, "pt": "os cittas associadas ao conhecimento", "es": None}])
    assert corrected(project, "apply_term_agreement")[0]["pt"] == "os cittas associados ao conhecimento"
