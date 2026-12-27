"""Every generator must write exactly the data that is published.

If one of these fails, somebody corrected a data file without its source (or the other way round), and the next
rebuild would silently undo the correction.
"""
import json

import pytest

SRS = "data/srs"
WORK = "data/works/abhidhammavatara"
VERSES = f"{SRS}/abhidhammavatara_verses.json"
CORE = "data/dictionary/pali_core.json"


@pytest.mark.parametrize("script, inputs, output", [
    ("build_common_dictionary", [], "data/dictionary/common_pali.json"),
    ("build_abhidhamma_srs", [], f"{SRS}/abhidhamma_cards.json"),
    ("avatara_skeleton_source", [], f"{SRS}/abhidhammavatara_skeleton.json"),
    ("build_verse_bank", [WORK, f"{SRS}/abhidhammavatara_dataset.json"], VERSES),
    ("build_avatara_hints", [VERSES, CORE, f"{SRS}/abhidhammavatara_hints_en.json", "scripts/avatara_hint_overrides.json"],
     f"{SRS}/abhidhammavatara_hints.json"),
    ("build_avatara_synonyms", [VERSES, f"{SRS}/abhidhammavatara_words.json", "scripts/avatara_synonyms_pt.tsv"],
     f"{SRS}/abhidhammavatara_synonyms.json"),
])
def test_generator_reproduces_the_published_file(project, repo, script, inputs, output):
    (project.root / output).parent.mkdir(parents=True, exist_ok=True)
    project.link(*inputs)
    code, printed = project.run(script)
    assert code == 0, printed
    assert (project.root / output).read_bytes() == (repo / output).read_bytes()


def test_word_meanings(project, repo):
    project.link(VERSES, CORE, "scripts/avatara_hint_overrides.json", "scripts/avatara_wordgloss_overrides.json")
    project.load("build_avatara_hints")
    project.run("build_avatara_wordgloss")
    output = f"{SRS}/abhidhammavatara_words.json"
    assert (project.root / output).read_bytes() == (repo / output).read_bytes()


def test_study_dataset_keeps_its_date_when_nothing_changed(project, repo):
    output = f"{SRS}/abhidhammavatara_dataset.json"
    project.link(WORK)
    project.copy(output)
    assert project.run("build_abhidhammavatara_dataset")[0] == 0
    assert (project.root / output).read_bytes() == (repo / output).read_bytes()

    project.write(output, {**project.read(output), "units": []})
    project.run("build_abhidhammavatara_dataset")
    rebuilt = project.read(output)
    assert rebuilt["units"] and rebuilt["generatedAt"] != json.loads((repo / output).read_text("utf-8"))["generatedAt"]

    (project.root / output).unlink()
    project.run("build_abhidhammavatara_dataset")
    assert project.read(output)["cards"] == rebuilt["cards"]


def test_search_index(project, repo):
    project.link("data/manifest.json", "data/works")
    assert project.run("build_search_index")[0] == 0
    published = {p.name: p.read_bytes() for p in (repo / "data/search").iterdir()}
    assert {p.name: p.read_bytes() for p in (project.root / "data/search").iterdir()} == published


def test_contents_lists_point_to_the_right_files(project, repo):
    project.copy("data/manifest.json")
    project.link("data/works")
    code, printed = project.run("patch_chunk_starts")
    assert "unmatched=0" in printed
    assert project.read("data/manifest.json") == json.loads((repo / "data/manifest.json").read_text("utf-8"))


def test_the_corpus_has_no_defect_that_the_repair_script_knows(project):
    project.link("data/manifest.json", "data/works", "scripts/corpus_repairs_2026_12.json")
    assert project.run("repair_corpus_2026_12", "--check") == (0, "0 segments would change in 0 files\n")


def test_no_portuguese_in_english_card_texts(repo):
    cards = json.loads((repo / f"{SRS}/abhidhamma_cards.json").read_text("utf-8"))
    portuguese = set("não são está nos dos das porta reais espelho subtração primeiros sequência elos purificações".split())

    def english(node):
        if isinstance(node, dict):
            if "en" in node and "pt" in node:
                yield node["en"]
            else:
                for value in node.values():
                    yield from english(value)
        elif isinstance(node, list):
            for value in node:
                yield from english(value)

    texts = list(english(cards))
    assert len(texts) > 1000
    assert [t for t in texts if portuguese & set(t.lower().replace(":", " ").split())] == []
