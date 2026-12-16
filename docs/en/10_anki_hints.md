# Abhidhammāvatāra Anki: key-word hints

Notes for the Anki mode of *Study Abhidhammāvatāra* (`#/study-abhidhammavatara/anki`).

## What it does

Each verse card shows, under the Pāli on the front, a short list of **key words** with a gloss in the
interface language (pt / en / es). The hints are there to make recall easier. They are not a full word-by-word
translation: only a few strategic words per verse are glossed, and the words the learner already knows are
never glossed.

```
Front                                   Back (after "Show translation")
  Pāli lines (each word is a button)      the verse translation
  KEY WORDS                               the four rating buttons
    anuttaraṃ  unsurpassed
    sirasā     with the head
```

## Files

| File | Role |
| --- | --- |
| `data/srs/abhidhammavatara_hints.json` | The data the app reads. One entry per verse: `{ n, hints: [{ line, word, gloss: { pt, en, es } }] }`, plus `rules` and a `quality` block. |
| `scripts/build_avatara_hints.py` | Generates the file from the verse bank and the embedded Pāli dictionary. |
| `scripts/avatara_hint_overrides.json` | Hand-reviewed glosses by dictionary lemma, used instead of the dictionary sense when that sense is a poor fit for this text. |
| `data/srs/abhidhammavatara_hints_en.json` | The original hand-written English draft for chapter 0 (verses 1–7). The generator keeps those words and English glosses and adds pt/es. |
| `src/abhidhammavatara/anki-engine.ts` | `parseVerseHints`: a tolerant reader (malformed entries are skipped, a wrong file shape returns `null`). |
| `src/abhidhammavatara/anki-view.ts` | Renders the hint box (`.av-anki-hints`) on the card front. |
| `src/abhidhammavatara/ui.ts` | `ensureVerseHints`: fetches the file once, when the Anki tab is first opened. A failure leaves the cards working without hints. |

Regenerate after editing the overrides or the rules:

```bash
python3 scripts/build_avatara_hints.py
```

The script prints the smallest hint share per verse and how many verses fall below the target.

## Rules the generator applies

1. **At least 25% of each verse's unknown content words get a hint** (rounded up, one hint per lemma). The base is
   the words that *could* be hinted: content words with a gloss that are not excluded by the rules below.
2. **Known words are never hinted and never counted in the base.** The list (`untranslatableExcluded`) is
   Buddha, Dhamma, Tathāgata, Abhidhamma, Piṭaka, bhikkhu, deva, Saṅgha, citta, cetasika. A form that contains one
   of these stems (diacritics ignored, so `bhikkhū` and `bhikkhuno` are caught) is excluded, and so is any compound
   that has one of them as a part (for example `pāka+citta`), because its gloss would translate the known word.
3. **Known grammar is excluded too** (`grammarKnownExcluded`): the copula family (*hoti, honti, bhavati, bhavanti,
   atthi, natthi, siyā, siyuṃ*), the adverbs *tathā, idha, tattha*, and the prefix *sa*. Without this, "is" alone
   made up about a fifth of all hints.
4. **No hint** for the first word of each pāda, for particles, pronouns and other function words, or for
   capitalised proper names.
5. **Numerals are vocabulary**, so they can be hinted (they are not on the known list).
6. **Recurring lemmas first.** Within a verse the generator prefers words that recur across the work, because they
   pay off most in spaced repetition. Lemmas that occur in more than 300 verses are treated as already known.
7. **Compounds** are glossed by joining the glosses of their content parts (`moha + kavāṭa` →
   "delusion + door"). If any content part has no gloss, or the joined gloss is longer than 40 characters, the word
   is not hinted. Suffix-sized parts (two letters or fewer) and particle parts are ignored.
8. **Sandhi and case endings** (`-iti`, `-ti`, `-oti`, locative `-e`, and so on) are stripped as a fallback when a
   word is not in the dictionary as written.

## Current numbers

`quality` in the data file: 1,409 generated verses checked, smallest share 0.25, 0 verses below the target,
0 verses without hints, 1,996 hints in total (verses 1–7 are the hand-written chapter 0).

## Review status

The file is marked `auto-draft-review-pending`. All ~760 distinct hint words were read once and the clear errors
were fixed through `avatara_hint_overrides.json` (for example *kusala* "healthy" → "wholesome", *nāma* "called" →
"mentality", *khandha* "mass" → "aggregate", *pāka* "cooked" → "resultant", *vutta* "sown" → "said").
Glosses that are only roughly right can remain, especially for compounds. To fix one, add the lemma to the
overrides file and regenerate. Do not edit the generated JSON by hand: the next run would overwrite it.

## Decisions that are easy to change

- Whether numerals get hints (rule 5): remove the numeral handling in `gloss_of`.
- Whether the copula family counts as known (rule 3): edit `GRAMMAR_KNOWN` in the script.
- The 25% target: `MIN_HINT_SHARE` in the script.

## Tests

- `tests/unit/anki-avatara-hints.test.ts`: parser, shape of the generated file, known-word exclusion, the `quality`
  block, one-or-more hints per verse.
- `tests/unit/anki-avatara-coverage.test.ts`: engine and view edge cases (storage unavailable, corrupt state,
  completion screens, missing card, keyboard lookup, markup escaping).
- `tests/integration/anki-avatara-hints-flow.test.ts`: the Abhi-Avatāra UI loading the hints (success, HTTP error,
  network error, wrong shape, single fetch, lazy fetch).
- `tests/browser/anki-hints.spec.ts` (Playwright): eight viewport sizes × pt/en/es, with a console-error check.
- `tests/e2e/anki-avatara.e2e.ts` (puppeteer): the full flow against the real site, with hints checked card by
  card against the data file.
