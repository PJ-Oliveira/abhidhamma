import subprocess

import pytest


def site(project):
    project.write("css/style.css", "body{}")
    project.write("js/app.js", "import { a } from './lib/a.js';\nconst m = import(\"./lib/b.js?v=00000000\");\nimport x from 'pkg/c.js';\n")
    project.write("js/lib/a.js", "export const a = 1;\n")
    project.write("js/lib/b.js", "import '../app.js';\n")
    project.write("index.html", '<link rel="stylesheet" href="css/style.css"><script type="module" src="js/app.js"></script>')


def version(printed):
    return printed.split("v=")[1][:8]


def test_version_js_stamps_every_import_once(project):
    site(project)
    first = version(project.run("version_js")[1])
    app = project.read("js/app.js")
    assert f"from './lib/a.js?v={first}'" in app
    assert f'import("./lib/b.js?v={first}")' in app
    assert "'pkg/c.js'" in app
    assert project.read("js/lib/b.js") == f"import '../app.js?v={first}';\n"
    assert project.read("index.html").count(f"?v={first}") == 2

    before = (project.root / "index.html").stat().st_mtime_ns
    code, printed = project.run("version_js")
    assert (version(printed), "(0 js files" in printed) == (first, True)
    assert (project.root / "index.html").stat().st_mtime_ns == before


def test_version_js_changes_with_the_code_and_with_the_css(project):
    site(project)
    seen = {version(project.run("version_js")[1])}
    project.write("js/lib/a.js", "export const a = 2;\n")
    seen.add(version(project.run("version_js")[1]))
    project.write("css/style.css", "body{margin:0}")
    seen.add(version(project.run("version_js")[1]))
    (project.root / "css/style.css").unlink()
    seen.add(version(project.run("version_js")[1]))
    assert len(seen) == 4


def test_deploy_copies_only_the_site(project, monkeypatch, tmp_path_factory):
    commands = []
    monkeypatch.setattr(subprocess, "run", lambda command, **_: commands.append(command))
    site(project)
    for path in ("data/manifest.json", "data/works/w/fix.py", "data/works/w/texto.json", ".env", "src/app.ts", "dist/old.html"):
        project.write(path, "{}")
    elsewhere = tmp_path_factory.mktemp("elsewhere")
    (elsewhere / "dist").mkdir()
    (elsewhere / "dist/keep.txt").write_text("mine")
    monkeypatch.chdir(elsewhere)  # started from another folder, it must still work on the project

    code, printed = project.run("preparar_deploy")
    assert (code, commands) == (0, ["npm run build"])
    dist = project.root / "dist"
    assert sorted(str(p.relative_to(dist)) for p in dist.rglob("*") if p.is_file()) == [
        ".nojekyll", "css/style.css", "data/manifest.json", "data/works/w/texto.json", "index.html",
        "js/app.js", "js/lib/a.js", "js/lib/b.js",
    ]
    assert "Warning: File CNAME not found" in printed and "Warning: Directory fonts/ not found" in printed
    assert (elsewhere / "dist/keep.txt").read_text() == "mine"


def test_deploy_creates_dist_the_first_time(project, monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda *_, **__: None)
    site(project)
    assert project.run("preparar_deploy")[0] == 0
    assert (project.root / "dist/index.html").exists()


def test_deploy_stops_when_the_build_fails(project, monkeypatch):
    def fail(command, **_):
        raise subprocess.CalledProcessError(2, command)

    monkeypatch.setattr(subprocess, "run", fail)
    project.write("dist/index.html", "published")
    assert project.run("preparar_deploy")[0] == 1
    assert project.read("dist/index.html") == "published"


def segment(sid, pali="", **more):
    return {"id": sid, "rend": "bodytext", "pali": pali, **more}


def test_search_index_format(project):
    works = [{"id": "w", "parts": {"mula": {"files": ["a.json", "b.json"]}}}]
    project.write("data/manifest.json", {"groups": {"g": works}})
    project.write("data/works/w/a.json", [
        segment(1, "<b>Citta</b>  ñāṇa a 12"),
        segment(2, "  "),
        segment(3, None, pt="Olá mundo", en="citta"),
    ])
    project.write("data/works/w/b.json", [segment(9, "", en="x" * 200 + " ʼo")])
    project.write("data/search/shard_a.json", {})
    code, printed = project.run("build_search_index")
    assert code == 0 and "3 segments" in printed
    assert not (project.root / "data/search/shard_a.json").exists()
    index = project.read("data/search/index.json")
    assert (index["version"], index["blocks"], index["parts"]) == (2, 1, [["w", "mula"]])
    assert project.read("data/search/tokens_c.json") == {"citta": [0, 1]}
    assert project.read("data/search/tokens_n.json") == {"ñāṇa": [0]}
    segments = project.read("data/search/segments_0.json")
    assert segments == [[0, 0, 1, "Citta ñāṇa a 12"], [0, 0, 3, "Olá mundo"], [0, 1, 9, "x" * 90]]


def test_word_frequency(project):
    project.write("data/works/w/index.json", {"ignored": True})
    project.write("data/works/w/mula.json", [segment(1, "Citta <b>citta</b> rūpa 5"), segment(2, None)])
    code, printed = project.run("word_frequency")
    assert code == 0 and "total token occurrences: 3" in printed
    assert project.read("pali_word_freq.tsv") == "citta\t2\nrūpa\t1\n"


def test_core_dictionary_does_not_replace_the_full_one(project):
    path = "data/dictionary/pali_core.json"
    full = {"entries": [{"h": str(n)} for n in range(5000)]}
    project.write(path, full)
    code, _ = project.run("build_core_dictionary")
    assert "5000 entries" in code and project.read(path) == full

    assert project.run("build_core_dictionary", "--force")[0] == 0
    written = project.read(path)
    assert len(written["entries"]) == written["meta"]["count"] < 5000
    assert project.run("build_core_dictionary")[0] == 0  # same size: nothing is lost
    (project.root / path).unlink()
    assert project.run("build_core_dictionary")[0] == 0
    assert project.read(path) == written


def test_contents_entries_find_their_chunk(project):
    chunks = {
        "a.json": [{"id": 1, "rend": "chapter", "pali": "One"}, {"id": 2, "pali": "quoted"}, {"id": 2, "rend": "x", "pali": "Two is here"}],
        "b.json": [{"id": 2, "rend": "chapter", "pali": "Chapter Two"}, {"id": 5, "rend": "bodytext", "pali": "five"}],
        "c.json": [],
        "d.json": [{"id": 7, "rend": "bodytext", "pali": "seven"}],
    }
    for name, chunk in chunks.items():
        project.write(f"data/works/w/{name}", chunk)
    entry = lambda sid, text, rend="chapter": {"id": sid, "rend": rend, "text": text}
    toc = [
        entry(1, "One"),
        entry(2, "2. The second"),         # the heading wins over the text with the same id in a.json
        entry(5, "<i>five</i>"),           # no such heading: same id and text
        entry(7, "other words"),           # same id only
        entry(1, "One"),                   # before the previous entry: found by going back
        entry(99, "nowhere"),
    ]
    part = {"files": list(chunks), "toc": toc}
    project.write("data/manifest.json", {"groups": {"g": [{"id": "w", "parts": {"mula": part, "tika": {"files": []}}}]}})
    code, printed = project.run("patch_chunk_starts")
    assert "Patched 2 parts; TOC entries matched=5, unmatched=1" in printed
    fixed = project.read("data/manifest.json")["groups"]["g"][0]["parts"]["mula"]
    assert [e.get("chunk") for e in fixed["toc"]] == [0, 1, 1, 3, 0, None]
    assert (fixed["chunkStarts"], fixed["count"]) == ([1, 2, 7], 6)


@pytest.mark.parametrize("script", ["build_abhidhamma_srs", "build_abhidhammavatara_dataset"])
def test_importing_a_generator_writes_nothing(project, script):
    project.load(script)
    assert not list((project.root / "data").iterdir())
