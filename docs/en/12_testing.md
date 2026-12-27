# Testing

Five suites check the site and its data. Together they cover the TypeScript source, the service worker, the Python data scripts and the built site in a real browser.

## Run the tests

| Suite | Command | Checks | Needs |
|---|---|---|---|
| Unit and integration | `npm test` | `src/`, `service-worker.js`, `scripts/*.mjs`, in jsdom | nothing |
| Unit in Chromium | `npm run test:chromium` | the same tests in a real browser | Chromium |
| Python | `npm run test:python` | `scripts/*.py` and the data they produce | `pip install -r requirements-dev.txt` |
| End to end | `npm run test:e2e` | the built site in Chrome | the site on port 8765 |
| Views and screenshots | `npm run test:browser` | the Abhidhammāvatāra views at eight screen sizes | Chromium |

```bash
npm install
npm run build                     # the browser suites test js/, not src/
python3 -m http.server 8765 &     # E2E_BASE_URL selects another address
```

If the browser is not where the tools expect it, give its path in `PW_CHROMIUM_PATH` (Playwright, Chromium suite) or `E2E_CHROME` (end to end).

## Results of 27 December 2026

| Suite | Tests | Coverage |
|---|---|---|
| Unit and integration | 2,534 passed | 100 % of statements, branches, functions and lines |
| Python | 92 passed | 100 % of statements and branches of the scripts in use |
| Unit in Chromium | 2,516 passed, 12 not run | 99.9 % of statements, branches and lines, 100 % of functions |
| End to end | 649 passed | with the next row, at least 85 % of the lines of all compiled files |
| Views and screenshots | 161 passed | see above |

### Why the browser suites are not at 100 %

**Unit suite in Chromium.** Twelve tests and two test files run only in Node: they replace `window`, reload a module that was already loaded, or start a browser themselves. The few branches they cover are the ones missing here. All of them are covered by `npm test`.

**Built site.** The browser suites use the site as a reader does, so they cannot run code that no page reaches:

- `js/graph.js`, `js/srs.js`, `js/abhidhamma-srs/ui.js` and `js/ai-feature/ai-worker.js` are never loaded.
- Parts of the formal logic, the *sampayoga* rules and the older card scheduler have no screen that calls them.
- Some branches answer damaged data or missing browser features.

`npm test` covers all of this code.

## What each end-to-end file checks

| File | Checks |
|---|---|
| `corpus-sweep` | Every page of every text, in three languages: all segments present, no markup or missing values on screen |
| `resilience` | Files that cannot be loaded, storage refused or full, backup and restore, two open tabs, the site with no network |
| `accessibility` | Every screen against WCAG 2.2 A and AA with axe-core, in three languages, on desktop and phone |
| `exhaustive-lab` | Every chapter, level and drill of the Mnemonic Lab |
| `floating-elements` | The support card, the Debate button, short screens, the closed side panel, small targets |
| `reading-tools` | The dossier toolbar; inflected Pāli words lead to their dictionary entry |
| `reader`, `shell` | Tree, text, notes, history, bookmarks, routing, panels, install and offline buttons |
| `tools-dictionary-search`, `tools-export-debate` | Dictionary, search, EPUB and PDF export, debate |
| `anki-avatara`, `avatara-study`, `avatara-games`, `srs-entry`, `srs-mnemonic` | The study areas |

The interface was also explored by script and by eye at six screen sizes: [13_ui_audit.md](13_ui_audit.md).

## Python scripts

`tests/scripts/` runs each script on a small copy of the project, so the tests never change the real data. It also checks that:

- each generator gives the committed file again, byte for byte;
- the correction scripts find nothing left to correct;
- a script never overwrites corrected data without `--force`, and never writes when an option is mistyped.

`.coveragerc` lists the scripts left out of the 100 %, with the reason: migrations that ran once on data that no longer exists in that form, tools that need a database on the author's computer, and scripts that were replaced.

## Coverage of the built site

```bash
E2E_COVERAGE_DIR=coverage-e2e/raw npm run test:e2e
E2E_COVERAGE_DIR=coverage-e2e/raw npm run test:browser
node scripts/e2e_coverage.mjs coverage-e2e/raw
```

## Do the tests notice a mistake?

Full coverage shows that a line ran, not that a test would notice an error in it. To measure that, one operator or constant at a time was changed in the scoring and scheduling code, and the related unit tests were run on each change.

A sample of 88 changes over 11 files was taken on 27 December 2026. The first run noticed 65. It left out the app and integration tests, to keep it short.

New tests with exact values and boundaries now notice 17 of the other 23. The last 6 change nothing a reader can see:

| Change | Why nothing changes |
|---|---|
| `game-engine`: order key `0 / 1` becomes `0 / 2` | The order is the same |
| `verse-quest-engine`: a day is 1 ms longer | A review date moves by milliseconds |
| `confusion-engine`: `idx < 0` becomes `idx <= 0` | Index 0 is set to 0 |
| `search`: `rank < previous` becomes `<=` | The same value is stored again |
| `search`: the unused total of an empty query changes | The screen only looks at the result list |
| `dictionary`: an `input` event no longer bubbles | The app listens on the field itself |

This is a sample of the scoring, scheduling, storage and search code, not of the whole project.

## Defects found by these suites, now fixed

| Area | Defect | Test |
|---|---|---|
| Lab storage | An answer given while the saved progress was still loading was lost | `cov-srs-offline` |
| Service worker | The browser could stop it before a file was stored; a site in a folder kept an old page | `service-worker` |
| Mnemonic Lab | "Next question" could repeat the same few questions | `cov-engine` |
| Storage | The site did not start when the browser refuses storage, and the side panel stopped working when storage is full | `resilience`, `cov-app-ui` |
| Reader | After a failed load, a link to the same text or dossier did nothing | `resilience`, `cov-app-core` |
| Dictionary | A network failure was reported as "not available in this build", also while loading | `resilience`, `cov-dictionary` |
| Accessibility | Button names that did not contain their visible text, a list with a wrong role, faint footnotes, small links | `accessibility` |
| Texts | About 1,540 passages with misspelt Pāli, repeated terms or wrong gender | `test_language_policy.py` |
| Study cards | Portuguese text in English fields | `test_study_data_rules.py` |
| Scripts | Results that changed on every run, corrected data overwritten without warning, part of an API key printed | `test_reproducible_data.py`, `test_books_and_corpus.py` |

## Adding tests

- Give each fix a test that fails without it.
- Keep `npm test` and `npm run test:python` at 100 %. Do not skip a test to get there.
- After changing `src/`, run `npm run build` before the browser suites.
- `CACHE_NAME` in `service-worker.js` and `APP_OFFLINE_CACHE_NAME` in `offline-store.ts` must change together; a unit test checks it.
