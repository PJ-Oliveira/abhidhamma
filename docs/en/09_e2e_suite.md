# End-to-end suite: state, fixes and coverage (December 2026)

> This page is the record of the first repair of the suite. The current suites, commands and numbers are in
> [12_testing.md](12_testing.md).

## How to run

Two real-browser suites exist:

| Suite | Runner | Files | What it drives |
| --- | --- | --- | --- |
| E2E | vitest + puppeteer | `tests/e2e/*.e2e.ts` | The whole site: reader, tree, rail, panels, dictionary, search, export, debate, SRS entry, Mnemonic Lab, Abhidhammāvatāra Anki |
| Browser | Playwright | `tests/browser/*.spec.ts` | Abhidhammāvatāra Verse Quest, Study Cards, Synthesis, Anki hints, across 8 viewport sizes |

```bash
python3 -m http.server 8765          # E2E expects the site here (E2E_BASE_URL overrides it)
E2E_CHROME=/path/to/chrome npm run test:e2e
npm run test:browser                 # starts its own server on 8777
```

`tests/e2e/helpers.ts` adds `--no-sandbox` automatically when the tests run as root (containers, CI), so no
wrapper script is needed there. Run the E2E files one at a time on small machines: each file launches its own
Chrome, and running them all in parallel was killed for lack of memory in the cloud sandbox.

## Browser coverage

```bash
E2E_COVERAGE_DIR=coverage-e2e/raw npm run test:e2e
E2E_COVERAGE_DIR=coverage-e2e/raw npm run test:browser
node scripts/e2e_coverage.mjs coverage-e2e/raw [--fail-under=N]
```

Both suites write V8 coverage of the site's own scripts (`js/**`) for every page; the script merges them and
reports line coverage per compiled file, plus `coverage-e2e/summary.json`. It is line coverage of the JavaScript
the browser runs, not branch coverage and not mapped back to `src/*.ts`.

### Result on this branch

| Measure | Lines run | Lines | % |
| --- | ---: | ---: | ---: |
| All compiled files | 23,803 | 30,816 | 77.2 |
| Reachable from the browser (see below) | 23,803 | 28,487 | 83.6 |
| `abhidhammavatara/anki-engine.js` | 164 | 179 | 91.6 |
| `abhidhammavatara/anki-view.js` | 271 | 285 | 95.1 |

**100% is not reachable with a browser suite as the code stands.** These files are never executed by any page:

- `js/graph.js`, `js/srs.js`, `js/abhidhamma-srs/ui.js`: listed only in the offline precache list in `src/app.ts`;
  nothing imports them. They belong to features that are no longer on screen (see "Retired SRS modes").
- `js/ai-feature/ai-worker.js`: no code creates the worker.
- `js/types.js`, `js/abhidhamma-srs/types.js`, `js/abhidhammavatara/types.js`, `js/abhidhammavatara/verse-quest-types.js`:
  type-only modules, compiled to an empty `export {}`.

They are still covered by the unit suite (`npm test`), which runs them in jsdom. The largest reachable gaps are the
Abhidhammāvatāra Games and Study tabs (`game-view.js`, `game-engine.js`, `study-view.js`), the ontology logic used by
the debate panel, and the parts of `abhidhamma-srs/scheduler.js` that only the retired Abhidhamma deck used.

## Results

Before this work, on both `main` and this branch, the E2E suite failed in the same places. That was checked by
comparing the names of the failing tests file by file: `reader` 18 of 140, `shell` 12 of 115, `srs-entry` 23 of 23,
`srs-abhidhamma` 35 of 36, `srs-mnemonic` 5 of 50, `tools-dictionary-search` 1 of 50, `tools-export-debate` 1 of 60.
`srs-vocab` failed the same way as `srs-entry` (it opens a tab that no longer exists).

After: **447 of 447 E2E tests pass** and **142 of 142 Playwright tests pass**.

## What was wrong, and what changed

Almost every failure was a test that had fallen behind the product, not a product bug. One real bug was found.

| Area | Cause | Change |
| --- | --- | --- |
| Tree (`reader`, `shell`) | Contemporary Commentaries now nest **Author → Emphasis → Work**, collapsed. The tests clicked a work that was hidden inside a closed author node. | New helper `expandTreeAncestors` opens the closed ancestors first. The tree test models the author level, and a new test checks the nesting against the manifest. |
| Rail (`reader`, `shell`) | The rail has 8 buttons since **Abhi-Avatāra** was added; the tests expected 7. | Expectations list the 8th button (`navAvataraTitle` / `navAvatara`). |
| SRS (`shell`, `srs-entry`, `srs-abhidhamma`, `srs-vocab`) | The SRS area shows one mode, the **Mnemonic Lab**. The vocabulary and Abhidhamma-card modes were removed from `index.html` in "Study Abhidhammāvatāra added" (`c1844ea`), and `src/app.ts` no longer mounts them. | `srs-entry.e2e.ts` was rewritten for the single-mode area, including the old deep links (`#/srs`, `#/srs/vocab`, `#/srs/abhidhamma`), which must land on the Lab without errors. `srs-abhidhamma.e2e.ts` and `srs-vocab.e2e.ts` were deleted: they tested screens that no longer exist. Their history is in git if the modes come back. |
| Mnemonic Lab title (`srs-mnemonic`) | The Lab was renamed **Abhi-Saṅgaha Mnemonic Lab**, the same in pt/en/es (a Pāli-style proper name). | One `LAB_TITLE` constant; the language-switch test now waits for the tabs (which do change) instead of the title (which does not). |
| Export (`tools-export-debate`) | The corpus grew from 21 to 25 works; the count was hard-coded. | The count comes from the manifest. |
| **Dictionary on a 375 px phone (real bug)** | The inline frequency badge (`.dict-entry .pos`) carried a 6 px margin past the panel edge when the headword line was full, giving the whole page a horizontal scrollbar. | `css/style.css` (and `dist/css/style.css`): the headword wraps anywhere, the badge is `inline-block` with `max-width: 100%`. Caught by `tools-dictionary-search` "PHONE 375px: Dictionary panel … keeps the document within the viewport". |

## New tests

- `tests/e2e/anki-avatara.e2e.ts`: the Abhidhammāvatāra Anki mode end to end (overview, card front with key-word
  hints checked card by card against the data file in pt/en/es, reveal and ratings, persistence across a reload,
  exit, hints file blocked, phone layout).
- `tests/e2e/shell.e2e.ts`: no-overflow checks for the Anki overview and the Anki card with hints, at desktop,
  tablet and phone sizes.
- `tests/browser/coverage-fixture.ts`: Playwright `test` with optional coverage, used by all browser specs.

## Update: Study and Games tabs

Two new E2E specs drive the Study Abhidhammāvatāra tabs that had almost no browser coverage:

- `tests/e2e/avatara-study.e2e.ts` (16 tests): chapter map, act and dimension filters, chapter reader with its
  three commentary layers, read toggle, notes (persistence, markup shown as text), the study-card SRS (reveal,
  ratings, "no cards due", dimension filter), jumps to the Games tab, pt/es, phone layout.
- `tests/e2e/avatara-games.e2e.ts` (13 tests): lobby and chapter filter, a match in each of the four modes with
  right, partial and wrong answers taken from the dataset, summary, history, persistence, replay, abandoning a
  match, pt/es, phone layout.

They found one real bug, now fixed: **after a match, the lobby showed stale stats and an empty history until the
page was reloaded.** The Games view kept the progress snapshot it was drawn with, while attempts and finished
matches are saved without redrawing the tab. `GameViewCallbacks.getProgress` now gives the view the parent's latest
progress (`src/abhidhammavatara/game-view.ts`, `src/abhidhammavatara/ui.ts`). Regression test:
`tests/integration/abhidhammavatara_games_history.test.ts`.

Browser line coverage after these specs (`scripts/e2e_coverage.mjs`, which now skips measurements taken on an older
build of a file, so numbers can only be under-reported):

| File | Before | After |
| --- | ---: | ---: |
| `abhidhammavatara/game-view.js` | 5.7% | 96.0% |
| `abhidhammavatara/game-engine.js` | 7.5% | 96.6% |
| `abhidhammavatara/study-view.js` | 55.1% | 97.7% |
| `abhidhammavatara/study-engine.js` | 10.3% | 88.5% |
| All `js/` files | 77.2% | 79.7% |
