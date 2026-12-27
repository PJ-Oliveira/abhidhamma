# Remediation & Enhancement Plan — December 2026

Written **before** any code or data change. Baseline: commit `241ca2e`, unit/integration suite
2370 passed + 1 `it.fails`, coverage 100 %.

Priority: **P1** wrong content, lost data or a dead feature · **P2** wrong behaviour with a workaround ·
**P3** polish. "Evidence" is what was measured, not assumed.

---

## 1. Audit inventory

### 1.1 Corpus and philology (`data/works`, `data/srs`)

| ID | P | Defect | Evidence | Root cause |
|---|---|---|---|---|
| C1 | 1 | Spanish accents replaced by digits/symbols: `surgi3`, `all1`, `dem##s`, `atenci%%n`, `As%3`, `rŦpa`, `visián` | ~850 tokens in ~230 segments, in contiguous batches; PT/EN/Pāli clean | Translation batches written with a broken escape; nothing validates the output |
| C2 | 1 | English placeholders published as text: `proofread_translation`, bare `id` | 24 segments in Yamaka 10, 86 in Paṭṭhāna 7/21/23 | JSON keys / "idem" stored instead of the translation |
| C3 | 2 | JSON debris in translations (`"}]` + three backticks, `”}, {`, `Sin }embargo`, `\"`) and `class=\"…\"` tags that never match | 3 ES, ~20 PT, 5 tags | Unparsed model output |
| C4 | 2 | `ı̄` (dotless i + combining macron) for `ī`; `ṁ` beside corpus-wide `ṃ`; `å`/`á`/`ä` for `ā` | 15 + 22 + 11 | PDF extraction |
| C5 | 2 | Non-words / non-policy forms: ES *delusión*, *defilamento/deflamento*; PT *Abidharma/Abhidharma*; undiacritised Pāli in translations | 791; counted by script; 16; ~200 | No lexicon check |
| C6 | 2 | lobha rendered *ganância* (PT) / *codicia* (ES), both listed as incorrect in knowledge base §9.2–9.3 | 510 / 824 where lobha is the only possible referent | Earlier policy passes did not cover the corpus |
| C7 | 2 | Study dataset breaks policy: *fenômeno/fenómeno*, *cármica/kármica/karmic*, *comentarial* (PT), *odio/codicia/engaño* | 86 strings | Same |
| C8 | 3 | 45 running page headers in *Physical Phenomena* (OI-008) | listed in `07_open_issues` | PDF extraction |

### 1.2 Search

| ID | P | Defect | Root cause |
|---|---|---|---|
| S1 | 1 | Any word in more than 50 segments is unreachable past the 50th | `MAX_POSTINGS_PER_TOKEN = 50` in the indexer |
| S2 | 1 | Multi-word queries miss true matches | Lists truncated **before** intersecting |
| S3 | 2 | `patthana` does not find `paṭṭhāna`; `ṁ`/`ṃ` differ | No folding |
| S4 | 1 | One network failure kills search until reload, reported as "no results" | `null` cached; ready flag set on failure |
| S5 | 3 | Markup indexed as words | Tags not stripped from translations |
| S6 | 3 | Results do not say which work they are from | Never rendered |

### 1.3 Dictionary

| ID | P | Defect | Root cause |
|---|---|---|---|
| D1 | 1 | `jhānaṃ` (1 732×) opens *jha*, `nibbānaṃ` (827×) opens *nibba*, `kilesaṃ` *kila*, `visesaṃ` *visa* | `-ānaṃ`/`-esaṃ` read as genitive plural; accusative never tried |
| D2 | 1 | Negated terms (`naupanissaye`, 598×) open the **positive** term, inverting the meaning | `na-` stripped before the `na+…` compound map is consulted |
| D3 | 2 | `jātiyā` opens *jātiya*, `diṭṭhiyā` *diṭṭhiya*; numeral `navahi` opens *vahi* | Missing `-iyā → -i`; numeral *nava* treated as a negation |

### 1.4 Offline / PWA

| ID | P | Defect |
|---|---|---|
| P1 | 1 | "Offline 100 %" is shown although modules, word data and search shards are missing and failures are swallowed |
| P2 | 2 | `CORE_ASSETS` lacks the hints data; background precache runs outside `waitUntil` |
| P3 | 2 | Offline fallback uses `ignoreSearch` first, so it can mix versions |
| P4 | 3 | `register()` resolving to `undefined` throws |

### 1.5 App shell, UI, accessibility

| ID | P | Defect |
|---|---|---|
| A1 | 2 | `?q=` deep links are parsed, then erased |
| A2 | 1 | Unknown work/part gives a blank page; fractional chunk sticks on "Loading…" |
| A3 | 2 | A load failure says "no results" |
| A4 | 2 | Prev/next bar thousands of px below the fold on desktop (`it.fails`) |
| A5 | 2 | First rail switch shrinks the panel (`it.fails`) |
| A6 | 1 | Bookmarks collide across chunks (ids repeat) and store raw HTML (two `it.fails`) |
| A7 | 2 | Unticking both Pāli and translation leaves an empty page |
| A8 | 3 | Settings from storage unvalidated; debate double-click race; debug logs |
| A9 | 2 | Axe: export selects unnamed (critical), 24 progress bars unnamed, donate button contrast 2.99:1; chapter `<li>` and tree not keyboard/AT friendly; bookmark button has no state |
| A10 | 3 | Tree opens the wrong caret; graph writes an invalid colour (`it.fails`) |

### 1.6 Export

| ID | P | Defect |
|---|---|---|
| E1 | 1 | A chunk that fails to load is skipped, giving a silently truncated book |
| E2 | 2 | Spanish exports print Portuguese/English notes although `notes_es` exists |
| E3 | 2 | "Tipiṭaka Chaṭṭha Saṅgāyana — Pāḷi & Translation" on modern books and translation-only files |
| E4 | 3 | Hardcoded authors; export language ignores UI language; filename drops diacritic letters; ZIP DOS date 0; ES *Comentarial* |

### 1.7 Study Abhidhammāvatāra

| ID | P | Defect |
|---|---|---|
| V1 | 1 | Verse Quest L1 offers an identical translation as a distractor and marks it wrong (25 groups) |
| V2 | 1 | L2 cloze can hide the same word twice: unsolvable (144 candidate verses) |
| V3 | 1 | "Only accents differ" is shown when words are wrong or missing |
| V4 | 2 | Checkpoint state leaks into the next session; no way to leave one |
| V5 | 2 | L3 input is erased after answering; stale streak; "Train" silently does nothing |
| V6 | 1 | Backup omits all Anki progress |
| V7 | 2 | IndexedDB aborts (quota) never settle the promise |
| V8 | 2 | Unsaved note lost on "mark as studied"; SRS count ignores filters |
| V9 | 2 | Synthesis: keyboard cannot detach a tile; re-snapping inflates the bond count |

### 1.8 Mnemonic Lab

| ID | P | Defect |
|---|---|---|
| M1 | 1 | Re-clicking Verify farms streak and mastery |
| M2 | 1 | Cittas 82–89 differ between 89/121 modes but share one mastery key |
| M3 | 1 | Reverse-mode mistakes never come back for review |
| M4 | 1 | Reverse/synthesis options reshuffle on answering; the chosen one may vanish |
| M5 | 1 | Reverse clue identical for several cittas, one accepted |
| M6 | 2 | Portuguese in fields shown in every language (~55) |
| M7 | 2 | Spanish explanations drop facts present in PT and EN (~160 strings) |

---

## 2. First-draft approach and critical self-review

Each draft fix was challenged; the right-hand column is what survived.

| Draft | Weakness found | Refined decision |
|---|---|---|
| C1: regex `digit → accent` | Ambiguous (`est1` = *está*/*esté*; `all1` = *allí*/*allá*); footnote digits (`citta1`) are legitimate | Explicit token map in a script, contextual overrides per segment, contemporary books excluded; idempotent; a corpus test fails on any new corruption |
| C5/C6: global replace | Changes gender agreement; rāga, abhijjhā and taṇhā also give *codicia* | Only feminine→feminine swaps, only where the Pāli has *lobha* and no competing term. Masculine *odio/engaño/ódio* in the corpus needs sentence-level review: recorded as an open issue, **not** mass-edited |
| C8: delete headers | Segment ids are referenced by bookmarks and TOC | Ids never renumbered; only listed segments removed; TOC pointers checked by test |
| S1: remove the cap | Index already 102 MB because shards copy segment records; removing the cap would explode it | One shared segment table, shards hold integer postings only; measure size before accepting |
| S1: same filenames | Installed service workers would mix formats | New filenames + `version` field; cache bump in both places |
| S3: fold only | Exact spelling would lose rank | Rank exact, then folded |
| D1/D2: trust the `forms` map | The map is itself wrong for `arahato`, `kāyo`, `gato`, `taṇhāya` | Fix candidate order; consult the map first **only** for `na+…` compounds |
| P1: hand-extend the list | It drifts again | Derive from the service worker's list and test the two against the import graph |
| A4: `overflow` on the reader | Scroll position, TOC highlight and tests may use window scroll | Inspect every scroll listener first; mobile layout untouched |
| A6: new bookmark key | Orphans existing bookmarks | Old entries carry their chunk, so migrate on load; test with v1 data |
| E1: throw on failure | One flaky request would kill a 180-chunk export | Retry, then fail with a message naming the part; never save a partial file |
| V6: bump schema | Older app versions would reject the backup | Optional field, same version |
| M2: rename all keys | Users lose mastery | Only 121-mode lokuttara gets a new key; an existing shared entry stays with 89 mode, the one mapping that is certain not to over-credit 121 |
| M1: disable the button | Tests and keyboard users rely on it after a *wrong* answer | Disable only once solved |
| M4: seed from the question | Same question would always look the same | Choices computed once when the question is drawn |
| M7: machine-check numbers | Would reward padding | Hand-written Spanish; the test only checks the figures match |

**Performance.** Corpus tests must stay in seconds; search shards are loaded per initial as today.
**Coupling.** `CACHE_NAME` ↔ `APP_OFFLINE_CACHE_NAME`, `js/` and `dist/` are generated — rebuilt last, once.

**Out of scope, stated openly.** No backend, API or database exists. OI-007 needs the source PDF.
Terminology on hold in OI-010 (*sahajāta*, *sappaṭigha*, *pīti*) stays untouched. A sense-by-sense
review of 96 448 trilingual segments (OI-009) is not claimed.

---

## 3. Execution order

1. Corpus repair scripts → data → corpus tests (C1–C8)
2. Dictionary (D1–D3)
3. Search index v2 and client (S1–S6)
4. Shell, reader, accessibility (A1–A10)
5. Offline (P1–P4)
6. Export (E1–E4)
7. Abhidhammāvatāra (V1–V9)
8. Mnemonic Lab (M1–M7)
9. Rebuild index, bump cache, build, deploy copy, docs

**Exit criteria.** Every fix has a test that fails without it; the four-metric coverage stays at 100 %;
unit, E2E and Playwright suites all pass; no `it.fails` left; no skipped test.

---

## 4. Outcome

All items were carried out. Work on them also turned up the following.

- **C1** affected 414 segments, more than first counted.
- **C6** was completed only where the replacement keeps the agreement of the sentence; the rest is OI-012.
- **C8** covered six printed books, not one. The six also had contents entries pointing at the wrong file, missing `languages` fields and labels that did not match their headings.
- **S1** The new index holds every posting in 37.5 MB, where the capped one took 102 MB.
- **V** The Abhidhammāvatāra questions with prepared options always listed the right one first. The study streak never expired. Experience from the final verse was missing from the session total. The backup left out the Anki cards.
- **M2** Mastery of the 121-mode cittas 82–89 saved before this change counts for the 89 mode only.
- **M4** An answered question is also replaced when the level, drill or chapter changes, since its solution was on screen.
- **Not changed:** the support card covers some reading text on desktop and has no close button; this is a decision for the project owner.

Checks at the end of the work: 2,466 unit and integration tests, 478 browser tests (Puppeteer) and 161 Playwright tests, all passing; statement, branch, function and line coverage of the unit suite 100 %. Five Playwright screenshots of the Synthesis canvas no longer matched even before this work (the canvas is 8 to 36 pixels taller) and were taken again.

### Second pass

The test suites were then widened to the Python scripts, a real Chromium, every page of every text, failures, offline use and accessibility. They found more defects, all fixed. The list, the numbers and the limits are in [`en/12_testing.md`](en/12_testing.md); the text corrections are in [`05_philological_corrections_en.md`](05_philological_corrections_en.md), section 7.
