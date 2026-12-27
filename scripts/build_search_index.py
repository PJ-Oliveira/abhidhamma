"""Builds the client-side inverted search index over all segments (Pāli + EN/PT/ES translations).

Reads data/manifest.json + data/works/*/*.json and writes to data/search/:

  index.json          {"version", "blockSize", "blocks", "parts": [[workId, partKey]], "shards": {letter: file}}
  tokens_<letter>.json  {token: [first segment number, then the distance to each next one, ...]}
  segments_<n>.json   [[part number, chunk, segment id, snippet], ...] for blockSize consecutive segments

A segment's number is its position in the corpus. Each segment is stored once, and every posting is kept: the
former format repeated the segment records in all 47 shards and dropped each token's postings after the first 50,
so common words silently lost most of their results.

Tokens keep their diacritics, so an exact match can rank first, but they are filed under their first letter
without diacritics: "jhana", "Jhāna" and "ñāṇa"/"nana" need one shard each. src/search.ts mirrors fold().
"""
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
WORKS_DIR = DATA_DIR / "works"
OUT_DIR = DATA_DIR / "search"

VERSION = 2
BLOCK_SIZE = 1024
TAG_RE = re.compile(r"<[^>]+>")
TOKEN_RE = re.compile(r"[^\W\d_]+", re.UNICODE)
MIN_TOKEN_LEN = 2
SNIPPET_LEN = 90


def fold(text):
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def plain_text(html_or_text):
    text = unicodedata.normalize("NFC", TAG_RE.sub("", html_or_text or ""))
    return re.sub(r"\s+", " ", text).strip()


def make_snippet(seg):
    for lang in ("pali", "pt", "en", "es"):
        text = plain_text(seg.get(lang))
        if text:
            return text[:SNIPPET_LEN]
    return ""


def tokens_of(seg):
    text = " ".join(plain_text(seg.get(lang)) for lang in ("pali", "en", "pt", "es")).lower()
    return {tok for tok in TOKEN_RE.findall(text) if len(tok) >= MIN_TOKEN_LEN}


def write(name, payload):
    path = OUT_DIR / name
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return path.stat().st_size


def main():
    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    parts = []
    records = []
    postings = defaultdict(list)

    for group_works in manifest["groups"].values():
        for work in group_works:
            for part_key, part in work["parts"].items():
                parts.append([work["id"], part_key])
                for chunk_idx, file_name in enumerate(part["files"]):
                    for seg in json.loads((WORKS_DIR / work["id"] / file_name).read_text(encoding="utf-8")):
                        snippet = make_snippet(seg)
                        if not snippet:
                            continue
                        for tok in tokens_of(seg):
                            postings[tok].append(len(records))
                        records.append([len(parts) - 1, chunk_idx, seg["id"], snippet])

    shards = defaultdict(dict)
    for tok in sorted(postings):
        numbers = postings[tok]
        shards[fold(tok)[0]][tok] = [numbers[0], *(b - a for a, b in zip(numbers, numbers[1:]))]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for pattern in ("shard_*.json", "tokens_*.json", "segments_*.json"):
        for old in OUT_DIR.glob(pattern):
            old.unlink()

    size = 0
    files = {}
    for number, key in enumerate(sorted(shards)):
        # Letters outside a–z (ª, ʼ …) get a number, so that every file name stays plain ASCII.
        files[key] = f"tokens_{key if key.isascii() else number}.json"
        size += write(files[key], shards[key])
    blocks = range(0, len(records), BLOCK_SIZE)
    for number, start in enumerate(blocks):
        size += write(f"segments_{number}.json", records[start:start + BLOCK_SIZE])
    size += write("index.json", {
        "version": VERSION, "blockSize": BLOCK_SIZE, "blocks": len(blocks), "parts": parts, "shards": files,
    })

    print(f"{len(records)} segments, {len(postings)} tokens, {sum(map(len, postings.values()))} postings")
    print(f"{len(files)} token files + {len(blocks)} segment files: {size / 1_000_000:.1f} MB")


if __name__ == "__main__":
    main()
