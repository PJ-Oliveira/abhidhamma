"""Runs the scripts of the data pipeline inside a temporary project, never on the real one.

A script finds its project from __file__, so each one is executed with a __file__ inside the temporary folder.
It is compiled under its real path, which lets coverage report it where it lives (coverage prefers __file__ when
both have the same file name, hence the "run_").
"""
import json
import shutil
import sys
import types
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]
SCRIPTS = REPO / "scripts"


class Project:
    def __init__(self, root, monkeypatch, capsys):
        self.root, self.monkeypatch, self.capsys = root, monkeypatch, capsys
        (root / "scripts").mkdir()
        (root / "data").mkdir()
        monkeypatch.chdir(root)
        # Packages of plain content next to the scripts (srs_chapters, avatara_chapters).
        monkeypatch.syspath_prepend(str(SCRIPTS))

    def write(self, path, content):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content if isinstance(content, str) else json.dumps(content, ensure_ascii=False), encoding="utf-8")
        return target

    def read(self, path):
        text = (self.root / path).read_text(encoding="utf-8")
        return json.loads(text) if path.endswith(".json") else text

    def copy(self, *paths):
        """Copies files or folders of the real project."""
        for path in paths:
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            (shutil.copytree if (REPO / path).is_dir() else shutil.copy)(REPO / path, target)

    def link(self, *paths):
        """Links big input files that the script only reads."""
        for path in paths:
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.symlink_to(REPO / path)

    def load(self, name, main=False):
        """Executes a script as a module, or as the main program."""
        module = types.ModuleType("__main__" if main else name)
        module.__file__ = str(self.root / "scripts" / f"run_{name}.py")
        source = (SCRIPTS / f"{name}.py").read_text(encoding="utf-8")
        if not main:
            self.monkeypatch.setitem(sys.modules, name, module)
        exec(compile(source, str(SCRIPTS / f"{name}.py"), "exec"), module.__dict__)
        return module

    def run(self, name, *args):
        """Runs a script from the command line: (exit code or message, printed text)."""
        self.monkeypatch.setattr(sys, "argv", [f"scripts/{name}.py", *args])
        self.capsys.readouterr()
        code = 0
        try:
            self.load(name, main=True)
        except SystemExit as stop:
            code = stop.code or 0
        captured = self.capsys.readouterr()
        return code, captured.out + captured.err


@pytest.fixture
def project(tmp_path, monkeypatch, capsys):
    return Project(tmp_path, monkeypatch, capsys)


@pytest.fixture(scope="session")
def repo():
    return REPO
