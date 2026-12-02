# Technical & Philological Audit — December 2026

Scope: export (PDF/EPUB), PT-BR terminology, code defects, UI/accessibility, corpus data.
Method: baseline (`tsc` clean, 182 tests green, 2 unhandled errors) → real exports generated with headless Chrome for every work × language mode × format (248 files + full-corpus EPUB/PDF) and machine-checked → read-only code/UI and PT audits → fixes → regression tests (`tests/unit/audit-2026-12.test.ts`) → rebuild → full suite (217 tests, 0 unhandled errors).

Backward compatibility: no public function signature was narrowed. `loadAndRenderDossier` gained an *optional* 5th parameter; `buildSectionBodyAndToc` output is unchanged except for the TOC label of repeated chapters; stored data formats are unchanged.

---

## A. Export (EPUB / PDF)

### A1 — Repeated chapter titles in the table of contents
- **Issue:** Three works bundle several treatises inside one part (`abhidhammavatara` mūla = Abhidhammāvatāra + Nāmarūpapariccheda + Paramatthavinicchaya; `abhidhammavatara` ṭīkā; `vibhanga` ṭīkā = two layers; `abhidhammamatika` mūla). Their chapter headings (`1. Paṭhamo paricchedo`, `Ganthārambhakathā`, `1. Khandhavibhaṅgo`, …) therefore occur 2–4× in the same part, so the EPUB NCX/nav and the PDF contents list showed apparently "repeated chapters" with identical labels. Body content was *not* duplicated (verified: no duplicated anchor ids, no repeated segment ids).
- **Fix:** `buildSectionBodyAndToc` now qualifies the 2nd, 3rd… occurrence of an identical chapter label with a Roman ordinal (`… (II)`, `… (III)`). The first occurrence and all unique labels are untouched; running-title de-duplication still compares *raw* labels, so existing behaviour is preserved. Verified by re-exporting the three works and re-parsing the NCX. Tests: "Export TOC: recurring chapter titles…".

### A2 — Doubled side margins in EPUB
- **Issue:** `html, body { margin: 4% 5% }` applied the margin to both elements, nesting them (≈ 10% per side).
- **Fix:** added `html { margin: 0 }` after the shared rule; `<body>` keeps the margin. No other style touched.

### A3 — Everything else verified, no change needed
For all 21 works × 8 language modes × EPUB+PDF and the two full-corpus books: EPUB `mimetype` first/stored, all XML well-formed, manifest↔files↔spine consistent, NCX/nav/inline links all resolve, no duplicate ids, Gentium Book Plus embedded (PDF fonts "emb yes", body 13 pt, headings 13.5–17 pt), `@page` numbering present. Remaining "duplicate paragraph" hits are genuine repetitions of the canonical text (Abhidhamma pericopes), not export errors.

---

## B. Code defects

### B1 — Unhandled `TypeError: chapters is not iterable` (Abhidhamma SRS)
- **Issue:** `AbhidhammaSrsUI.init()` accepted any JSON (corrupted cache entry, unexpected response) and later threw inside `render()`, outside the `try/catch`.
- **Fix:** shape validation (`Array.isArray(chapters/cards)`) → falls into the existing error UI. Removed the 2 unhandled errors from the test run.

### B2 — "Today" computed in UTC (SRS)
- **Issue:** `toISOString().slice(0,10)` defined the day for streaks, daily new-card quota, `extraNewDate` and due-date comparison. For a UTC-3 user, studying after 21:00 local stamped `lastSessionDate` with tomorrow's date, so the next morning's session still saw the previous day's counters (e.g. 12/12 new cards already studied → no new cards offered), and review cards became due up to 3 h early.
- **Fix:** `localDayString` / `previousLocalDayString` (calendar arithmetic, DST-safe) in `abhidhamma-srs/scheduler.ts` (exported) and a private copy in `srs.ts`; all UTC-day sites replaced. Backup file names intentionally unchanged. First launch after upgrade may reset the *daily* counters once (stored UTC date ≠ local date); totals are preserved.

### B3 — Corrupted storage payloads
- **Issue:** valid JSON of the wrong shape (`"null"`, `"{}"`) in history/bookmarks/stats keys crashed callers (`.filter` on a non-array, NaN counters).
- **Fix:** shape guards in `state.ts load()`, `srs.ts loadStats/loadSrsState`, `scheduler.ts loadAnkiStats` (missing counters coalesced to 0).

### B4 — Object.prototype keys treated as words
- **Issue:** `Object.prototype` members resolved for plain-object lookups: `shard.postings["constructor"]` (search never finished), `formsMap["constructor"]`, and `SUPPLETIVE["constructor"]` (found during test authoring; selecting the word *constructor* made `lookupPali` throw `q.startsWith is not a function`).
- **Fix:** `Object.hasOwn` guards in `search.ts` and `dictionary.ts` (3 sites).

### B5 — Stale dossier fetch overwrote the reader
- **Issue:** `loadAndRenderDossier` wrote `container.innerHTML` after the fetch even when the user had navigated elsewhere.
- **Fix:** optional `isStale` callback checked right after the fetch; `selectDossier` passes `() => reqSeq !== selectWorkSeq`.

### B6 — Malformed hash chunk index
- **Issue:** `#/tipitaka/w/p/abc` → `Number("abc")` = NaN → reader stuck on "Loading…", indicator "NaN / n".
- **Fix:** non-finite chunk index falls back to 0.

### B7 — Offline cache version
- Cache bumped `v34 → v35` in both `service-worker.js` and `offline-store.ts` (they must match, otherwise the app deletes the SW cache on every load) so clients fetch the corrected JS/CSS/data; new module `js/a11y.js` added to the precache list.

---

## C. UI / accessibility

| ID | Issue | Fix |
|---|---|---|
| C1 | Vocabulary-SRS progress counter ("0 / 20") was a child of the 6 px, `overflow:hidden` bar → invisible. | Counter is now a sibling of the bar. |
| C2 | On short phones the flipped SRS card overflowed its flex-shrunk wrapper and the rating buttons covered the answer text. | `.srs-card-wrap { flex-shrink: 0 }`. |
| C3 | Tree nodes, history, bookmarks and search results were `div`s with click handlers only — unreachable by keyboard/screen reader. | New `a11y.ts#makeActivatable` (tabindex, `role=button`, Enter/Space → click); applied to all four. |
| C4 | Icon-rail buttons were named by an emoji when the label is hidden (≤ 800 px); A−/A+ buttons unlabeled. | `aria-label` + `data-i18n-aria-label` (existing mechanism), icons `aria-hidden`; new i18n keys `fontDecrease/fontIncrease` (PT/EN/ES). |
| C5 | WCAG AA contrast: accent text 3.2–3.7:1, muted-on-soft 4.18, white on rating/install buttons 2.8–4.3. | `--accent #85431f`, `--text-muted #65533f`, `--translation-bar #4d6b52`, buttons `#b45309/#1e8449/#1f6fa5/#a04000/#2e7d32` — all ≥ 4.5:1 (asserted by test). |
| C6 | No reduced-motion handling; touch targets < 44 px. | `prefers-reduced-motion` block; `@media (pointer: coarse)` min 44 px (reader bookmark toggles intentionally excluded to keep line layout). |

---

## D. PT-BR terminology in source (normative glossary: `docs/09_abhidhamma_knowledge_base_pt.md`)

| File | Before → After | Rationale |
|---|---|---|
| `mnemonic-lab/nary-chapters-data.ts` | Delusão / Ignorância (Moha) → **Ilusão (Moha)**; Não-Delusão → **Não-Ilusão** | moha = ilusão; "ignorância" = avijjā |
| same | Cobiça / Ganância (Lobha) → **Avidez (Lobha)**; Ódio / Aversão (Dosa) → **Aversão (Dosa / Paṭigha)** | glossary rows lobha/dosa |
| same | Faculdade Vital Psíquica → **Faculdade Vital** | no psychological overlay |
| `ai-feature/debate-scenarios.ts`, `ontology/kathavatthu_logic.ts` | Citta (mente/Mente) → **Citta (consciência/Consciência)**; "o Aṭṭhakathā" → **"a Aṭṭhakathā"**; Asaññasatta (não-percipiente) → **(sem percepção)** | citta ≠ mente; gender of *aṭṭhakathā*; consistent with corpus rule E |
| `i18n.ts`, `export.ts` | "comentariais / Comentarial" → **"dos comentários" / "do Comentário"** | not a Portuguese word |
| `abhidhamma-srs/ui.ts` | Devidas Agora → **Pendentes Agora** | calque of "due" |

Deliberately **not** changed (reported for decision): `Cloze`, `Ālambaṇa`/`Ārammaṇa` (both attested), `Pāḷi` vs `Pāli` spelling, finger/joint label word order in `mnemonic-lab/data.ts`, kusala = "benéfico/salutar/salubre" policy split, kilesa spellings, `pali_core.json` English-contaminated senses.

---

## E. Corpus & data (PT field only) — `scripts/apply_pt_audit_fixes.py`

Idempotent script (`--dry-run` default, `--apply`). Only the `pt` field of a segment is ever modified; each file's own JSON format (indent=2 or compact) and trailing-newline state are preserved. Verified against `git show HEAD:<file>` for all 112 rewritten files: identical segment counts, ids, order and keys; `pt` is the only differing field (3,365 segments, ~5,040 replacements). A second run reports 0 changes. Search shards rebuilt with `scripts/build_search_index.py` (95,322 segments).

| ID | Issue (root cause) | Fix | Count |
|---|---|---|---|
| E1 | Machine-translation corruption: `a <word>er` collapsed into `<word>endo` (`qualquendo`, `mulhendo`, `lídendo`, `tivendo`, `supendo`, `sequendo`), swallowing the preposition/article ("em relação qualquendo lugar" ← "em relação a qualquer lugar"). | Restored the swallowed `a`: `a qualquer`, `a mulher`, `a líder`, `a tiver`… (sentence-initial → `A …`). All hits reviewed by eye. | 201 |
| E2 | `nenhoutro/a`, `algoutro/a` (fused words). | `nenhum(a) outro/a`, `algum(a) outro/a`. | 162 |
| E3 | English/Spanish leaks: `Opponent`, `elements`, `states`, `But`, Spanish `la`/`del`/`hay`/`los`, `Origenação`. | `Oponente`, `elementos`, `estados`, `Mas`, `a`/`do`/`há`/`os`, `Originação`. Strict boundaries so enclitics (`ajudá-los`, `analisá-la`) are untouched. | ~250 |
| E4 | Orthography: `Habil`, `supermundan-`, `aeon`, `píxel/píxeis`. | `hábil`, `supramundan-`, `éon`, `pixel/pixels` (PT-BR). | 265 |
| E5 | Pāli terms without diacritics in PT text: `Sakavadi/Paravadi/Theravadin`, `jhanas`, `parinibbana`, `vipassana`, `Patthana`, `bhavanga`, `rupa`; Sanskritised `nirvanas`. | `Sakavādī/Paravādī/Theravādin`, `jhānas`, `parinibbāna`, `vipassanā`, `Paṭṭhāna`, `bhavaṅga`, `rūpa`, `nibbānas`. URLs/HTML attributes skipped. | ~2,300 |
| E6 | Terminology (glossary: moha = *ilusão*): `delusão`. | `ilusão`. | 571 |
| E7 | asaññasatta rendered "inconsciente" (saññā = perception, not consciousness). Gated on the segment's Pāli containing `asaññasatt/asaññabhav`. | `sem percepção`. "inconsciente" elsewhere untouched. | 1,278 |
| E8 | Single-segment defects: `&amp;` artifact (yamaka), doubled "isso isso", `carmas`→`kammas`, "Estais benéfico (anāmaya)" (kusala→benéfico applied blindly). | Fixed individually. | 7 |
| E9 | `pali_core.json` PT-PT spellings (`acç`, `activ`, `assumpç`, `actual`, `selecç`) and typo `salutare`. `facção` explicitly excluded. | PT-BR spellings; sense `pt` fields only. | 67 |
| E10 | `vocabulary.json`: duplicate card id `pah_na` (pahāna / pahīna) made two cards share one SRS state (state map keyed by id). | Second card → `pah_na_2` (first keeps its key, so stored progress is kept). Usage texts for kilesa / paṭiccasamuppāda / mānānusaya de-anglicised. | 4 |
| E11 | `abhidhamma_cards.json` card 168: "Não-ódio" for adosa. | "Não-aversão" (KB glossary). | 3 |
| E12 | `vocabulary_blocks.md`: kamma-paccaya "12ª" (it is 13th), dhammadhātu "18º" (17th), `bhavanga-citta`. | Corrected. | 3 |

### Open items left deliberately for a human decision
- `vocabulary_blocks.md` Bloco 7: the sūkhuma-rūpa sentence is doctrinally wrong (16 = 28 − 5 pasāda − 7 gocara; "10 pasāda / 4 mahābhūta" is incorrect) and Bloco 10 still recommends `hábil` for kusala against the glossary (`salubre`).
- Corpus kusala policy (benéfico 11k / salutar 3k / insalutar 1k), kilesa spellings (≈378, need article agreement), `mente` for citta (≈8.6k), `parinirvana` (≈19), `abhidhammamatika/mula__2` id 2059 stray `\2"`.
- `pali_core.json`: ≈11,000 senses with English words / wrong gender need regeneration, not regex.
- 16 segments with PT/EN length ratio outside 0.45–2.0 (possible misalignment), e.g. `dhammasangani/attha__1` id 1285.

---

## F. Round 2 — Level-1/Level-2 follow-ups and the Pāli-terms policy (2026-12-02)

User policy decision: **kusala, akusala, kilesa, citta, manas, cetasika are not translated in Portuguese**; sahajāta, sappaṭigha, pīti and paṭiccasamuppāda are ON HOLD (renderings untouched). Glossary updated in `docs/09_abhidhamma_knowledge_base_pt.md` §9.2.

### F1 — Verification of exports (Level 1)
- **Issue:** EPUB validity had only been checked structurally.
- **Fix/verification:** all 124 single-work EPUBs plus the full-corpus EPUBs re-generated with the final code/data and validated with **epubcheck 5.4.0: 0 fatals / 0 errors / 0 warnings**. NCX re-parsed: 0 duplicated chapter-level labels inside any part. PDF pages (TOC + body) inspected visually: Gentium embedded, legible, correct hierarchy.

### F2 — Pāli-terms policy in the corpus — `scripts/apply_pt_terms_policy.py`
Idempotent, `pt`-only, gated on the segment's own Pāli (viññāṇa also renders "consciência"; hita renders "benéfico"). 17,541 segments / 142 files changed; verified against a pre-run snapshot (same ids/order/keys, only `pt` differs); second run = 0 changes.
- **kilesa** — corrupted spellings (defilezas, deflições, deforções, defileções, defasamentos, defunções…), contaminações and strictly-gated impurezas → `kilesa(s)` (≈3,000). Gender follows the corpus majority (kilesa feminine, citta/cetasika/manas masculine) and determiners/adjectives next to the replaced noun were re-inflected; ≈40 unsafe agreement cases skipped.
- **kusala/akusala** — benéfico/salutar/hábil/saudável/salubre → `kusala`; prejudicial/insalutar/inábil/inabilidoso/insalubre → `akusala` (17,581 applied, 4,560 skipped by gate). Where the Pāli has only *na-kusala*, "não-benéfico" became "não-kusala" (716) rather than conflating it with akusala.
- **citta / manas / cetasika** — mente/consciência/fatores mentais → `citta`, `manas`, `cetasika` where the Pāli proves it (≈22,500); the rest deliberately left (see open items).
- **Level-1 spelling items** — `parinirvana`→`parinibbāna`; capitalised `Jhanas/Vipassana/Parinibbana`; stray `\2"` regex-backreference artefact (10 occurrences, not only the one reported).

### F3 — `pali_core.json` PT glosses regenerated
- **Issue:** ≈14,000 of 41,483 sense glosses were word-for-word machine translations with English words left in ("fez tal um thing", "para pour (sobre)"), wrong gender, calques.
- **Fix:** candidates selected by token overlap with the English gloss + English function words (14,668 senses); 10 reviewers translated PT-BR glosses from the English source following the policy (Pāli terms kept; no fenômeno/karma/dharma/nirvana; PT-BR orthography); 13,951 changes merged (13,958 senses differ from HEAD including the earlier spelling pass). Verified: only `pt` differs; headwords, roots, forms, meta, ES/EN untouched; file format preserved; sampled 22 random glosses by eye. Corrections included restoring sutta abbreviations machine-translated to "um" (AN→"um3.86"). `facção` was excluded from the spelling pass.

### F4 — UI/app strings and SRS cards under the policy
`insalubre/salubre`, kilesa/cetasika/citta renderings in `src/` and both SRS data files changed to the Pāli terms (≈140 src strings, 174 + 78 data leaves); "Checksum" leaking into PT category labels → "Verificação" (the `mode: "checksum"` identifier untouched). Tests that pinned the old strings were updated with the same intent; new `tests/unit/pali-terms-policy.test.ts`.

### F5 — Level-2 items
| ID | Issue | Fix |
|---|---|---|
| F5a | With Pāli hidden, a segment without translation had its translation line hidden — the bookmark button lives there. | Line kept visible when Pāli is hidden; unchanged when Pāli is shown. |
| F5b | Debate pill overlapped the 60 px bottom navigation bar on ≤860 px. | `bottom: 68px` under that media query (validated by the real-browser multi-viewport test). |
| F5c | "Cache for offline" button unreachable on Safari/iOS/Firefox (only shown by `beforeinstallprompt`). | Shown when the event is not supported, not standalone, and Cache API exists. |
| F5d | `vocabulary.json`: `compounds` held single-character arrays — 5-character *truncated* strings split per character (original lost). | 52 complete values restored to word lists; 267 unrecoverable fragments removed (field is optional and not displayed). `usage: "common"` (3 cards) replaced by Portuguese notes. |
| F5e | `vocabulary_blocks.md`: wrong rūpa count for dhammāyatana ("10 pasāda / 4 mahābhūta", "paññatti"), "psicologicamente saudável", Sanskrit "kośala". | 52 + 16 + 1 = 69 (28 − 5 pasāda − 7 gocara); anti-psychologised wording; *kosalla*; policy note. |
| F5f | `docs/09` PT glossary in PT-PT spelling. | PT-BR (contato, errônea, correta, objeto, fenômeno). |
| F5g | 160 PT/EN length-ratio outliers. | Inspected: PT is faithful to the Pāli; the defect is on the **English** side (truncated/misplaced EN, and Paṭṭhāna "pe"-repetition lists with placeholder EN). Not a PT error — left, documented. |

### Left unchanged on purpose (decision or scope)
`Pāḷi` spelling (consistent across all languages, matches the Chaṭṭha Saṅgāyana convention), `Ālambaṇa`/`Ārammaṇa` (both attested, consistently `Ālambaṇa` in the lab), `Cloze`; on-hold terms; "consciência" for viññāṇa (≈11,300 corpus segments, ≈60 UI strings), prose "mente" (≈10,500 corpus), "Purificação da Mente" (cittavisuddhi stage name — undecided), `answerPali` fields in `ch0-synthesis.ts` (rendered in all languages), dictionary headwords of the policy terms (glossing is their job), "impureza" rendering āsava/asubha, "pensamento" (vitakka), "coração" (hadaya).

---

## G. Round 3 — policy expansion, full PT dictionary review, real-browser audit (2026-12-02)

User decisions: the untranslated-terms policy is extended to **63 Pāli terms in both PT and ES**; *dhamma* is rendered "realidade(s)/realidad(es)", never "fenômeno"; sahajāta, sappaṭigha, pīti remain on hold. (Memory: `pali-terms-policy`.)

### G1 — Measuring the dictionary (step 1)
- **Issue:** the earlier heuristic (English tokens in the PT gloss) selected only 14,668 senses; a random 300-sense sample of the other 26,815 reviewed independently by two reviewers showed **73–78 % defective** (agreement 94.7 %, κ = 0.86): word-for-word grammar errors ("para um quem caminha"), homograph mix-ups (*issa* = bear), calques.
- **Fix:** all 26,815 remaining PT glosses reviewed in 18 batches against the English source and the policy; 20,727 changed (batch 00 changed only 15 % — an independent re-check of 300 of its untouched glosses found 5 % defects, 16 corrected). Verified: only `pt` differs from HEAD; 34,387 of 41,483 senses now differ from the original machine translation.
- **Follow-up fixes:** `delusão`→`ilusão` (10), `insalubre` (5), uniform-overwrite mistake in the *akusala* entry caught by review and restored.

### G2 — Tier-1 terms (vedanā, saññā, sati, paññā, dukkha, taṇhā, upādāna, samādhi, jhāna, hiri, ottappa)
- Corpus (PT + ES, ≈ 12,300 segments each), ≈ 313 SRS-card leaves and ≈ 100 UI strings per language now use the Pāli word; genders: feminine vedanā/saññā/sati/paññā/taṇhā/hiri, masculine dukkha/upādāna/samādhi/jhāna/ottappa; adjacent determiners re-inflected; unsafe agreement cases skipped and counted. Spanish also received the six earlier terms in UI strings and cards.
- Residuals found by the browser audit and fixed: 106 `\2` regex-backreference artefacts in the **ES** corpus (same bug fixed earlier for PT), 106 remaining *salubre/insalubre/salubridade/insalubridade* in the PT corpus → `kusala/akusala`.

### G3 — Real-browser audit (headless Chrome, PT/ES/EN × desktop/mobile)
Every chunk of every part of every work (148 files) rendered with the exact JSON segment count, no stuck loading, no NaN/undefined/raw tags; all panels, language switching, font/visibility settings, chapter nav and prev/next, part tabs, word-click → dictionary, bookmarks/history persistence (incl. keyboard activation), search (72 stress queries, 0 misses; NFC and NFD input), dictionary lookups, dossier, vocabulary SRS rating, Abhidhamma SRS (10 chapter views), Mnemonic Lab (62 pillar/chapter/mode combinations), Debate (7 scenarios), EPUB+PDF generation: **0 console errors, 0 page errors, 0 failed requests** in all six configurations. EPUBs re-validated with epubcheck 5.4.0: 0 errors/warnings.
- **Not exercised by the audit (stated limits):** Abhidhamma-SRS chapters 1–9 are locked until progress is earned, so their cards were not rendered in the UI (only chapter 0); card text itself was scanned in the data files. Content of the other 3 lab pillar modes was clicked, not read.

### Still open (ES not yet reviewed)
Spanish dictionary glosses (≈ 41k) and Spanish corpus/UI text beyond the policy terms have **not** been quality-reviewed; kusala/akusala/kilesa/citta/cetasika/manas are not yet applied to the Spanish corpus; the 52 remaining policy terms (paccaya, khandha, ārammaṇa, rūpa, āyatana, dhātu, viññāṇa, magga, phala, bhava, kamma, vipāka, cetanā, manasikāra, āsava, diṭṭhi, avijjā, māna, lobha/dosa/moha, mettā/karuṇā/muditā/upekkhā, saddhā, anicca/anattā, nibbāna, paramattha, paññatti, sabhāva, saṅkhāra, abyākata, sobhana, javana, bhavaṅga, saṅkhata/asaṅkhata, paṭiccasamuppāda, saṃsāra…) await composite-term rules (e.g. "condição de objeto") before the corpus pass.
