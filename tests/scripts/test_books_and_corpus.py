"""Scripts that bring texts into the library: databases, PDFs and machine translation, each with a stand-in."""
import json
import sqlite3
import subprocess
import sys
import types
from pathlib import Path

import pytest

MANIFEST = "data/manifest.json"
BOOK = "the-buddhas-path"


# --- extract_data.py -------------------------------------------------------------------------------------------

def databases(project, script, rows):
    """One table per source, in each of the four databases."""
    for lang, (path, column) in script.DBS.items():
        with sqlite3.connect(path) as db:
            for source in {s["table"] for w in script.WORKS for part in w["parts"].values() for s in part}:
                db.execute(f'CREATE TABLE "{source}" (id INTEGER, rend TEXT, paranum TEXT, "{column}" TEXT)')
                db.executemany(f'INSERT INTO "{source}" VALUES (?,?,?,?)', [(i, r, n, t[lang]) for i, r, n, t in rows])


def texts(pali, en="", pt="", es=None):
    return {"pali": pali, "en": en, "pt": pt, "es": es}


def test_extract_data_needs_its_databases_and_protects_the_corpus(project):
    code, _ = project.run("extract_data")
    assert "Source databases not found" in code and not (project.root / "tipitaka-roman-pali.db").exists()

    databases(project, project.load("extract_data"), [])
    project.write(MANIFEST, {"mine": True})
    code, _ = project.run("extract_data")
    assert "--force" in code and project.read(MANIFEST) == {"mine": True}


def test_extract_data_builds_the_works(project, monkeypatch):
    script = project.load("extract_data")
    monkeypatch.setattr(script, "CHUNK_SIZE", 3)
    rows = [
        (1, "chapter", "", texts('<p rend="chapter">1. <i>Cittaṃ</i></p>', " One ", "Um", "Uno")),
        (2, None, "5", texts('<hi rend="paranum">5</hi><hi rend="dot">.</hi> A <hi rend="bold">b</hi>  c<pb ed="M"/><note> var </note>')),
        (3, "bodytext", None, texts("")),
        (4, "bodytext", None, texts(None, en="only English")),
        (5, "subhead", None, texts("<i></i>")),
        (6, "subhead", None, texts("Two")),
        (7, "bodytext", None, texts("end")),
    ]
    databases(project, script, rows)
    script.main()
    manifest = project.read(MANIFEST)
    work = next(w for w in manifest["groups"]["abhidhamma"] if w["id"] == "dhammasangani")
    part = work["parts"]["mula"]
    assert part["files"] == ["mula__0.json", "mula__1.json"] and part["count"] == 6
    assert part["toc"] == [{"id": 1, "rend": "chapter", "text": "1. Cittaṃ"}, {"id": 6, "rend": "subhead", "text": "Two"}]
    first = project.read("data/works/dhammasangani/mula__0.json")
    assert first[0] == {"id": 1, "rend": "chapter", "paranum": None, "pali": "1. <i>Cittaṃ</i>", "en": "One", "pt": "Um", "es": "Uno"}
    assert (first[1]["rend"], first[1]["paranum"], first[1]["notes"]) == ("bodytext", "5", ["var"])
    assert first[1]["pali"] == 'A <b>b</b> c<sup class="var-note" data-note="0">[1]</sup>'
    assert (first[2]["pali"], first[2]["en"]) == ("", "only English")
    assert project.read("data/works/dhammasangani/index.json") == work


def test_extract_data_keeps_whole_chunks(project, monkeypatch):
    script = project.load("extract_data")
    monkeypatch.setattr(script, "CHUNK_SIZE", 2)
    body, head = {"rend": "bodytext"}, {"rend": "chapter"}
    assert script.chunk_segments([body, body]) == [[body, body]]
    assert script.chunk_segments([body, body, body, head, body]) == [[body] * 3, [head, body]]
    assert script.chunk_segments([]) == [[]]


# --- integrate_books.py ----------------------------------------------------------------------------------------

RAW = "\n".join([
    "The", "Buddha's Path", "", "Nina van Gorkom", "", "ISBN 123", "", "$Id: x", "", "Contents ........ 4", "12", "",
    "Preface", "", "1 The Four Noble Truths", "", "Short Heading", "", "a small line", "", "The end of it",
    "", "First line of a", "paragraph that is long enough.", "",
])


def test_integrate_books_adds_a_new_book(project, monkeypatch):
    project.write(MANIFEST, {"groups": {}})
    monkeypatch.setattr(subprocess, "run", lambda *_, **__: types.SimpleNamespace(returncode=0, stdout=RAW.encode()))
    code, printed = project.run("integrate_books", "buddhas-path")
    assert code == 0 and "1 book(s) integrated" in printed
    segments = project.read(f"data/works/{BOOK}/texto.json")
    assert [(s["rend"], s["pali"]) for s in segments] == [
        ("book", "The Buddha's Path"), ("subhead", "Nina van Gorkom"), ("chapter", "Preface"),
        ("chapter", "1 The Four Noble Truths"), ("subhead", "Short Heading"), ("bodytext", "a small line"),
        ("bodytext", "The end of it"), ("bodytext", "First line of a paragraph that is long enough."),
    ]
    entry = project.read(MANIFEST)["groups"]["comentarios"][0]
    assert entry["id"] == BOOK and entry["parts"]["texto"]["count"] == 8
    assert [e["text"] for e in entry["parts"]["texto"]["toc"]][1:] == ["Preface", "1 The Four Noble Truths", "Short Heading"]


def test_integrate_books_protects_a_corrected_book(project, monkeypatch):
    other = {"id": "other", "parts": {}}
    project.write(MANIFEST, {"groups": {"comentarios": [other, {"id": BOOK, "title": "T", "languages": ["es"], "parts": {}}]}})
    project.write(f"data/works/{BOOK}/texto.json", [{"id": 1, "pt": "corrigido"}])
    before = project.read(MANIFEST)
    code, printed = project.run("integrate_books", "buddhas-path")
    assert "[skip]" in printed and "Nothing to integrate" in printed
    assert project.read(MANIFEST) == before and project.read(f"data/works/{BOOK}/texto.json")[0]["pt"] == "corrigido"

    # Forced, from the extraction of an earlier run.
    cached = [{"id": n, "rend": "bodytext", "pali": "x"} for n in range(6)]
    project.write(f"scripts/extracted/{BOOK}.json", cached)
    assert project.run("integrate_books", "buddhas-path", "--force")[0] == 0
    groups = project.read(MANIFEST)["groups"]["comentarios"]
    assert groups[0] == other and groups[1]["languages"] == ["es"] and groups[1]["title"] == "The Buddha's Path"


def test_integrate_books_writes_nothing_without_a_text(project, monkeypatch):
    project.write(MANIFEST, {"groups": {}})
    project.write(f"scripts/extracted/{BOOK}.json", [])  # left by a failed extraction

    def missing(*_, **__):
        raise FileNotFoundError

    monkeypatch.setattr(subprocess, "run", missing)
    monkeypatch.setitem(sys.modules, "fitz", None)
    monkeypatch.setitem(sys.modules, "pdfplumber", None)
    code, printed = project.run("integrate_books")
    assert code == 0 and "EMPTY" in printed and "Nothing to integrate" in printed
    assert not (project.root / "data/works").exists()
    assert project.run("integrate_books", "no-such-book") == (1, "No book matched filter: no-such-book\n")


class Pdf(list):
    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    def close(self):
        pass

    @property
    def pages(self):
        return self


def broken(_):
    raise ValueError("damaged file")


def test_integrate_books_tries_each_pdf_reader(project, monkeypatch, capsys):
    script = project.load("integrate_books")
    long = "word " * 40
    outputs = [b"short", b"", long.encode()]
    monkeypatch.setattr(subprocess, "run", lambda *_, **__: types.SimpleNamespace(returncode=0, stdout=outputs.pop(0)))
    assert script._try_pdftotext("x") is None and script._try_pdftotext("x") is None
    assert script._try_pdftotext_simple("x") == long

    monkeypatch.setattr(subprocess, "run", lambda *_, **__: types.SimpleNamespace(returncode=0, stdout=b"short"))
    assert script._try_pdftotext_simple("x") is None
    page = types.SimpleNamespace(get_text=lambda _: long, extract_text=lambda: long)
    empty = types.SimpleNamespace(get_text=lambda _: "", extract_text=lambda: None)
    reader = types.SimpleNamespace(open=lambda _: Pdf([page]))
    nothing = types.SimpleNamespace(open=lambda _: Pdf([empty]))
    damaged = types.SimpleNamespace(open=broken)
    for fitz, plumber, found in ((reader, None, True), (nothing, reader, True), (damaged, damaged, False), (nothing, nothing, False)):
        monkeypatch.setitem(sys.modules, "fitz", fitz)
        monkeypatch.setitem(sys.modules, "pdfplumber", plumber)
        assert (script.extract_raw("x") == long) is found
    assert "[PyMuPDF error] damaged file" in capsys.readouterr().out

    simple = [b"", long.encode()]
    monkeypatch.setattr(subprocess, "run", lambda *_, **__: types.SimpleNamespace(returncode=0, stdout=simple.pop(0)))
    assert script.extract_raw("x") == long
    monkeypatch.setattr(subprocess, "run", lambda *_, **__: types.SimpleNamespace(returncode=1, stdout=b""))
    assert script._try_pdftotext_simple("x") is None


def test_integrate_books_splits_long_books_at_headings(project, monkeypatch):
    script = project.load("integrate_books")
    monkeypatch.setattr(script, "CHUNK_SIZE", 2)
    seg = lambda sid, rend: {"id": sid, "rend": rend, "pali": f"<b>{sid}</b>"}
    segments = [seg(1, "bodytext"), seg(2, "bodytext"), seg(3, "bodytext"), seg(4, "chapter")]
    index = script.write_work({"id": "w", "title": "W"}, segments)
    part = index["parts"]["texto"]
    assert (part["files"], part["chunkStarts"]) == (["texto__0.json", "texto__1.json"], [1, 4])
    assert part["toc"] == [{"id": 4, "rend": "chapter", "text": "4"}]
    assert script.chunk_segments([]) == [[]]
    assert script.lines_to_paragraphs([" ", "", "a", "b"]) == ["a b"]
    assert script.classify_paragraph("The Buddha's Path") == "book"
    assert script.classify_paragraph("Rob Kirkpatrick") == "subhead"
    assert script.classify_paragraph("One Two Three Four Five Six Seven Eight Nine Ten Eleven") == "bodytext"


# --- translate_books.py ----------------------------------------------------------------------------------------

@pytest.fixture
def gemini(project, monkeypatch):
    """A stand-in for the Gemini library: answers come from the list, exceptions are raised."""
    answers, models = [], []

    class Model:
        def __init__(self, model_name, **_):
            models.append(model_name)

        def generate_content(self, text):
            answer = answers.pop(0) if answers else f"PT {text}"
            if isinstance(answer, Exception):
                raise answer
            return types.SimpleNamespace(text=answer)

    package = types.ModuleType("google")
    package.generativeai = types.ModuleType("google.generativeai")
    package.generativeai.configure = lambda api_key: None
    package.generativeai.GenerativeModel = Model
    package.generativeai.GenerationConfig = dict
    monkeypatch.setitem(sys.modules, "google", package)
    monkeypatch.setitem(sys.modules, "google.generativeai", package.generativeai)
    monkeypatch.setattr("time.sleep", lambda _: None)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    return types.SimpleNamespace(answers=answers, models=models)


def test_translate_books_never_prints_the_key(project, gemini):
    code, printed = project.run("translate_books", BOOK)
    assert code == 1 and "GEMINI_API_KEY não configurada" in printed
    project.write(".env", "# comment\n\nnot a setting\nGEMINI_API_KEY='secret-key-123456789'\n")
    code, printed = project.run("translate_books", BOOK)
    assert code == 1 and "diretório não encontrado" in printed and "secret" not in printed


def test_translate_books_fills_only_what_is_missing(project, gemini):
    project.write(".env", "GEMINI_API_KEY=k")
    seg = lambda sid, pali, rend="bodytext", **more: {"id": sid, "rend": rend, "pali": pali, "pt": "", **more}
    project.write(f"data/works/{BOOK}/texto__0.json", [
        seg(1, "The Buddha's Path", "book"), seg(2, "Nina van Gorkom", "subhead"), seg(3, "Preface", "chapter"),
        seg(4, "New heading", "chapter"), seg(5, "Done", pt="Feito") | {"pt": "Feito"}, seg(6, ""),
        seg(7, "dhamma and karma"), seg(8, "refused"), seg(9, "   "),
    ])
    project.write(f"data/works/{BOOK}/texto__1.json", [seg(10, "Done") | {"pt": "Feito"}])
    gemini.answers[:] = ["Novo título", "o fenômeno, os fenômenos e o karma", ValueError("blocked by the safety filter")]
    code, printed = project.run("translate_books", "buddhas")
    assert code == 0 and "Resolvido" in printed and "Próximo livro" in printed
    assert [s["pt"] for s in project.read(f"data/works/{BOOK}/texto__0.json")] == [
        "", "", "Prefácio", "Novo título", "Feito", "", "o dhamma, os dhammas e o kamma", "", ""]


def test_translate_books_saves_every_20_segments(project, gemini):
    project.write(".env", "GEMINI_API_KEY=k")
    last = project.load("translate_books").BOOK_ORDER[-1][0]
    project.write(f"data/works/{last}/texto.json", [{"id": n, "pali": f"Text {n}"} for n in range(21)])
    code, printed = project.run("translate_books", last)
    assert printed.count("[salvo]") == 1 and "Todos os livros concluídos" in printed
    assert all(s["pt"] for s in project.read(f"data/works/{last}/texto.json"))


def test_translate_books_moves_to_the_next_model(project, gemini):
    project.write(".env", "GEMINI_API_KEY=k")
    script = project.load("translate_books")
    translator = script.setup_gemini()
    gemini.answers[:] = [RuntimeError("429 quota")]
    assert translator.generate("x") == "PT x" and len(gemini.models) == 2
    gemini.answers[:] = [RuntimeError("503")] * len(translator.models)
    assert translator.generate("x") == ""
    assert translator.generate("x") == ""  # no model left
    assert translator.generate(" ") == "" and script.translate_text(translator, "x") == ""


def test_translate_books_explains_its_arguments(project, gemini):
    (project.root / f"data/works/{BOOK}").mkdir(parents=True)
    code, printed = project.run("translate_books")
    assert code == 0 and "✅ integrado" in printed and "⏳ não integrado" in printed
    assert "Ambíguo" in project.run("translate_books", "the-")[1]
    assert "ID não encontrado" in project.run("translate_books", "zzz")[1]
    project.write(".env", "GEMINI_API_KEY=k")
    assert "nenhum arquivo texto" in project.run("translate_books", BOOK)[1]


# --- audit_commentaries.py -------------------------------------------------------------------------------------

def test_audit_reports_each_kind_of_defect(project):
    ok = {"id": 1, "en": "Citta", "pt": "Citta", "es": "Citta"}
    decomposed = "a\u0301"
    english = "the mind is with the object that arises"
    bad = [
        {"en": "", "pt": "", "es": ""},
        {"id": 1, "en": f"{decomposed} saṁsāra", "es": f"{decomposed} fenómeno karma saṁsāra não del realidad subconsciente {english}",
         "pt": f"{decomposed} facto está a fazer fenômeno karma saṁsāra también um realidade inconsciente {english}"},
        {"id": 1, "en": "", "pt": " ", "es": " "},
        ok | {"id": 9},
    ]
    toc = lambda *ids: {"parts": {"texto": {"toc": [{"id": i} for i in ids]}}}
    project.write("data/works/lessons-in-abhidhamma/index.json", toc(1, 77))
    project.write("data/works/lessons-in-abhidhamma/texto.json", bad)
    project.write("data/works/dhamma-now/index.json", toc(1))
    project.write("data/works/dhamma-now/texto.json", {"segments": [ok]})
    code, printed = project.run("audit_commentaries")
    assert code == 0
    for kind in ("sem campo 'id'", "faltantes", "duplicados", "id 77 inexistente", "lusitanismos", "gerundio_pt", "fenomeno",
                 "psicologizacao", "sanscrito", "bad_diacritics", "espanhol_em_pt", "portugues_em_es", "concordancia_genero",
                 "vazamento_ingles", "nfc", "empty", "index.json não encontrado"):
        assert kind in printed, kind
    clean = printed.split(">>> OBRA: DHAMMA-NOW <<<")[1].split(">>> OBRA")[0]
    assert clean.count("[✓]") == 5

    script = project.load("audit_commentaries")
    errors = lambda: script.audit_book("dhamma-now-2")["structural_errors"][0]
    project.write("data/works/dhamma-now-2/index.json", "{")
    assert "texto.json não encontrado" in errors()
    project.write("data/works/dhamma-now-2/texto.json", "{")
    assert "Erro ao ler index.json" in errors()
    project.write("data/works/dhamma-now-2/index.json", "{}")
    assert "Erro ao ler texto.json" in errors()
    project.write("data/works/dhamma-now-2/texto.json", [ok, ok | {"id": 3}])
    assert "faltantes" in errors()
    project.write("data/works/dhamma-now-2/texto.json", [ok | {"id": 2}, ok])
    assert script.audit_book("dhamma-now-2")["structural_errors"] == []


def test_audit_finds_nothing_wrong_in_the_published_books(project):
    for book in ("lessons-in-abhidhamma", "dhamma-now", "dhamma-now-2"):
        project.link(f"data/works/{book}")
    printed = project.run("audit_commentaries")[1]
    assert "ERROS" not in printed and json.dumps(printed).count("Zero anomalias no Ingl") == 3


# --- data/works/the-buddhas-path/fix_script.py -----------------------------------------------------------------

def test_the_book_fix_script_works_wherever_the_project_is(tmp_path):
    """It finds the book next to itself, so it holds no path from the computer it was written on."""
    source = REPO / "data" / "works" / BOOK / "fix_script.py"
    assert "/Users/" not in source.read_text(encoding="utf-8")
    script = tmp_path / "fix_script.py"
    script.write_text(source.read_text(encoding="utf-8"), encoding="utf-8")
    for n in range(4):
        (tmp_path / f"texto__{n}.json").write_text(json.dumps([{"pali": "", "pt": "um realidade"}]), encoding="utf-8")
    done = subprocess.run([sys.executable, str(script)], cwd=tmp_path.parent, capture_output=True, text=True, check=True)
    assert done.stdout.count("Updated") == 4
    assert json.loads((tmp_path / "texto__3.json").read_text(encoding="utf-8"))[0]["pt"] == "uma realidade"


# --- personal paths --------------------------------------------------------------------------------------------

REPO = Path(__file__).resolve().parents[2]


def test_no_file_holds_a_path_from_a_personal_computer():
    found = subprocess.run(
        ["git", "grep", "-lE", r"/(Users|home)/[a-z][a-z0-9_-]*/(Desktop|Documents|Downloads|\.gemini)"],
        cwd=REPO, capture_output=True, text=True,
    )
    assert (found.returncode, found.stdout) == (1, "")


@pytest.mark.parametrize("script", ["fix_dict.py", "fix_issues.py", "scripts/update_translated_index.py"])
def test_a_migration_that_rewrites_data_asks_which_folder(script, tmp_path):
    done = subprocess.run([sys.executable, str(REPO / script)], cwd=tmp_path, capture_output=True, text=True)
    assert done.returncode == 1 and "SITE_FOLDER" in done.stderr
