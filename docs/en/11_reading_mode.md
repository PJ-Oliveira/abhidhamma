# Abhidhammāvatāra: Read & understand

Notes for the reading mode of *Study Abhidhammāvatāra → Verse Quest* (`#/study-abhidhammavatara/quest`,
the **📖 Read & understand** button on each chapter card).

## What it does

Before memorising, the learner reads a chapter verse by verse:

- **Word by word.** Every Pāli word is a button with its meaning underneath. The switch *Word-by-word meaning*
  shows all meanings at once (remembered in `localStorage`, key `av.read.interlinear`); with it off, tapping a word
  shows only that word's meaning. Terms the project never translates (sati, vedanā, citta, …) show the term itself in
  italics. A word with no trustworthy meaning shows `·` and can be looked up in the dictionary panel.
- **Verse skeleton** (chapters 1–24). The chapter is drawn as a tree of groups (e.g. *Cetasika › Sobhana (25) ›
  Sobhanasādhāraṇa (19)*) with each verse number hung on its branch; numbers turn green once the verse has passed
  exercise 1 (*Understand*). Each verse card shows where it sits, a **structure cue** (the arithmetic the verse
  encodes, e.g. `7 + 6 × 2 = 19`, `vīriya 105 = 121 − 16`), the Synthesis tiles of its group with the ones the
  verse names highlighted, and the other verses on the same branch.
- After answering any Verse Quest exercise, a folded *Structure and word by word* panel repeats both for that verse.

## Files

| File | Role |
| --- | --- |
| `data/srs/abhidhammavatara_words.json` | Surface form → `[pt, en, es, flag]`. Flags: `r` reviewed by hand, `t` Pāli term kept, `d` dictionary sense. |
| `data/srs/abhidhammavatara_skeleton.json` | `nodes` (id, parent, Pāli label, localized label, optional Synthesis tile ids) and `verses` (n, node, named tiles, cue). |
| `scripts/build_avatara_wordgloss.py` | Builds the word file from the verse bank, the dictionary and the overrides. Fails if a word of a reviewed chapter has no meaning. |
| `scripts/avatara_wordgloss_overrides.json` | Hand-reviewed meanings keyed by surface form; every compound and unresolved word of chapters 1–24, plus corrections that apply everywhere (`ca` = "and", `satāni` = "hundreds", …). |
| `scripts/avatara_skeleton_source.py` | Hand-curated source of the skeleton; writes the JSON and checks every link. |
| `scripts/build_avatara_hints.py` | Its `Resolver` class (word → lemma → gloss) is shared with the word builder. |
| `src/abhidhammavatara/skeleton-engine.ts` | Tolerant readers for both files, path and group lookups, line tokenizer. |
| `src/abhidhammavatara/reading-view.ts` | HTML for the interlinear verse, the structure block, the chapter tree, and their wiring. |
| `src/abhidhammavatara/verse-quest-view.ts` | The `read` phase, the chapter-card button and the after-answer panel. |
| `src/abhidhammavatara/ui.ts` | `ensureStudyAids`: fetches both files once with the verse bank; a failure leaves Verse Quest working without them. |

Regenerate after editing:

```bash
python3 scripts/build_avatara_wordgloss.py
python3 scripts/avatara_skeleton_source.py
```

## Current coverage

- Word by word: every word of chapters 1–24 (reviewed); 99% of all words in the work. Outside chapters 1–24,
  compounds the dictionary splits on its own are left without a meaning, because its splits are often wrong
  (`pañcuttarasate` → "five + said + tastes" instead of 105).
- Skeleton: chapters 1–24 (1409 verses on 276 nodes, 603 structure cues; the prologue, verses 1–7, is not on the tree). Other chapters show "skeleton not built yet".

## Extending to another chapter

1. Add the chapter's nodes and `put(...)` lines to `scripts/avatara_skeleton_source.py`; only write a cue you have
   checked against the text.
2. Run `python3 scripts/build_avatara_wordgloss.py` with the chapter added to `REVIEWED_CHAPTERS`: it lists every word
   still without a meaning. Add them to the overrides file, and scan the dictionary-sense words of the chapter for
   wrong senses.
3. Update the chapter range in `tests/unit/abhidhammavatara_reading.test.ts`.

## Tests

- `tests/unit/abhidhammavatara_reading.test.ts`: data coverage, the parsers, the HTML pieces and the Verse Quest flow.
- `tests/browser/avatara-reading.spec.ts`: phone, tablet and desktop, plus an axe scan.
