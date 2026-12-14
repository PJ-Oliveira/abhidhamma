# Abhidhammāvatāra games — learning audit and 30/60-day redesign

Scope: the four verse/text games (Gāthā Forge, Ekavidhādi Matrix, Codanā Arena, Lakkhaṇa-Upamā), the SRS cards,
and the three Synthesis challenge kinds (Concomitance, Border match, Quick classification).
Everything under "Evidence in the repo" was measured from `data/srs/abhidhammavatara_dataset.json`,
`game-engine.ts` and `study-engine.ts`. Everything under "Proposals" and "Protocol" is a design recommendation,
not something measured here. Study-time figures are planning estimates.

## 1. Critical audit

### Evidence in the repo
| Asset | Size | Coverage |
|---|---|---|
| SRS cards | 96 (24 chapters × 4: mūla-gāthā, tetrad-simile, numerical method, ṭīkā bridge) | 4 per chapter; prompts are chapter-level ("which topic does this passage open?"), not item-level |
| Gāthā Forge | 47 verses, 2 masked tokens each, 5 options + a ṭīkā choice | 3.4 % of ~1,395 verses; all 24 chapters |
| Ekavidhādi Matrix | 22 MCQ | 19 of 24 chapters (missing 11, 13, 16, 18, 21) |
| Codanā Arena | 8 debates | 8 chapters (1, 7, 9, 10, 11, 13, 20, 23) |
| Lakkhaṇa-Upamā | 10 clue→term MCQ | 7 chapters (2, 8, 10, 11, 18, 21, 23) |
| Synthesis | 170 tiles × 4 borders = 680 analytic facts | 3 random generators, no per-item memory |

### Cross-cutting bottlenecks
1. **No true spacing in the games.** `selectGameQueue` sorts by missed → unmastered → fewest attempts → oldest play. There is no due date, so an item can reappear minutes later or never. Only the 96 SRS cards use an SM-2-style scheduler.
2. **Mastery is declared too early.** `mastered = nextCorrect >= 2 || (correct && baseScore >= 140)`: one correct Gāthā Forge answer (140 pts) retires the item. That removes the very repetitions that build long-term retention, and one correct pick from a 5-option list can be luck.
3. **Recognition, not recall.** Every game is multiple choice (Gāthā: pick tokens from 5; Matrix/Upamā: pick 1 of n; Codanā: two MCQs). The synthesis checklist and yes/no border match are also recognition (the yes/no one is 50 % guessable). Free recall is where most of the testing-effect benefit comes from.
4. **Games and SRS are two disconnected memories.** A miss in a game does not touch a card's schedule, and a mastered card does not suppress a game item.
5. **Blocked, not interleaved.** The chapter filter encourages drilling one chapter at a time; there is no default mixed-chapter queue and no deliberate pairing of confusable items.
6. **No confidence or latency signal.** A lucky guess and a fluent recall score the same, and hypercorrection (high-confidence errors) is not exploited. Fluency, which is what "rapid recall" means, is never measured.
7. **Score rewards participation.** Partial credit (45/55 pts) and fixed per-game points are not tied to difficulty or to the memory state of the item.
8. **Coverage gaps.** Chapter 24 (the 24 paccayas) has no graph/relational game; vīthi/sequence order has none; numeric facts (counts, groupings) appear only in 24 "numerical method" cards.
9. **Feedback does not always send the learner back to the text.** Verse citations exist for the dataset games (`mulaSegId`) but not for Synthesis challenges.

### Per-game strengths and weaknesses
| Game | Strong | Weak |
|---|---|---|
| Gāthā Forge | Real Pāli text, verse-anchored, ṭīkā link | Only 2 masked tokens, options supplied, 47 verses, single exposure retires the item |
| Ekavidhādi Matrix | Numerical/structural method, explanation + formula | 22 items, 5 chapters empty, pure recognition |
| Codanā Arena | Highest cognitive level (diagnose + refute), cites ṭīkā | 8 items; two MCQs; valuable late, wasted early |
| Lakkhaṇa-Upamā | Trains the 4-criteria analytic lens | 10 items; clue→term only (never term→4 criteria) |
| SRS cards | Real scheduler, 4 ratings | Self-graded flip with chapter-level prompts; 96 cards cannot carry 1,395 verses |
| Synthesis: Concomitance | Fine discrimination, engine-derived key, explained per option | Checklist recognition; score rewards partial ticking |
| Synthesis: Border match | Fast, doctrinally exact | 50 % guess floor, no confidence |
| Synthesis: Classification | Clean category→division path | Recognition of 4 buttons; no per-item memory yet |

## 2. Proposed changes (each with its cognitive rationale)

**A. One memory model for everything (retrieval scheduling).** Give every atomic fact (verse, tile border, count, definition,
paccaya relation) an item id with an SRS state; every game result writes a rating into that item (correct+fast → Easy,
correct+slow → Good, wrong → Again). Build the daily queue from *due items across all chapters and games*.
Gain: real spacing, no duplicate bookkeeping, games become different *retrieval formats* of the same facts.

**B. Remove premature mastery.** Mastered only after ≥3 successful recalls at expanding intervals (≥ 7 days apart), consistent with the SRS rule (`MASTERED_INTERVAL_DAYS`). Gain: durable retention instead of one lucky pass.

**C. Free recall ladder (progressive fading) for Gāthā Forge.** Level 1 current cloze → 2 cloze with no options (typed, diacritic-tolerant: `rupa`≈`rūpa` accepted but corrected on screen) → 3 half-pāda → 4 full pāda from the first word → 5 whole verse. Promote a level only after a spaced success. Gain: production effect + desirable difficulty.

**D. Tetrad recall (new, uses the 170 tiles).** Show a dhamma; the learner produces lakkhaṇa, rasa, paccupaṭṭhāna, padaṭṭhāna (choose from a pool at first, type later). 170 × 4 = 680 scheduled facts. Reverse mode: given a function/manifestation, name the dhamma. Gain: the analytic core of the Abhidhamma, trained in both directions (reduces illusion of knowing).

**E. Set-recall instead of checklists.** "Name every cetasika of the sabbacittasādhāraṇa heptad / the 14 akusala / the 25 sobhana" by assembling the set from all 52, scored by precision *and* recall (F1), with count shown only after submission. Gain: free recall of lists with no cue that gives the answer away.

**F. Confidence + latency.** Before reveal: "sure / unsure / guess". Log response time. Hypercorrection: wrong+sure items get an immediate re-test and a shorter interval. A fluency target (e.g. category in < 3 s) is tracked per item. Gain: calibrates metacognition; turns "rapid evocation" into a number.

**G. Interleaving and confusable pairs.** The default queue mixes chapters and categories; a confusion log (which wrong answer was chosen) feeds a "contrast set" game (e.g. look-alike cittas, similar cetasikas, near-synonymous rasa/paccupaṭṭhāna). Gain: discrimination learning, the main source of Abhidhamma errors.

**H. Structure games.** (1) *Tree builder*: reconstruct the 89/121-citta and 52-cetasika taxonomy from memory, node by node. (2) *Numeric sprint*: 60 s of counts/groupings (4, 52 = 7+6+14+25, 28 rūpa = 4+24, etc.), always shown with the verse reference. (3) *Order game*: vīthi sequence, then paṭiccasamuppāda/process orders. (4) *24 paccaya graph*: given two dhammas, which conditions apply. Gain: the relational knowledge the current games never touch.

**I. Codanā Arena at scale, later.** Grow from 8 to ≥ 1 debate per chapter; move to weeks 3+ as application/transfer practice. Add "steelman the opponent" before the refutation. Gain: transfer and conceptual accuracy.

**J. Doctrinal rigour rules for every new item.** One source reference (chapter, verse, or ṭīkā segment) per item, shown in feedback. Keep the 89 vs 121 distinction explicit (the catalog models 89; the text also gives 121). Never translate technical terms away: keep Pāli in the answer key (`cetasika`, `citta`, `sabhāva`…). Spanish copy must follow the project policy tested in `pali-terms-policy.test.ts`. Any generated item is reviewed by a human reader of the text before release.

## 3. Prioritisation (effort vs impact)

| # | Change | Effort | Impact | When |
|---|---|---|---|---|
| 1 | B. mastery rule + A. due-based game queue | S | High | first |
| 2 | F. confidence + latency logging | S | High | first |
| 3 | Fill chapter gaps (Matrix 5 chapters, +verse citations in Synthesis feedback) | M | Medium | first |
| 4 | D. Tetrad recall on 170 tiles (data already exists) | M | Very high | second |
| 5 | C. Gāthā free-recall ladder | M | Very high | second |
| 6 | E. Set-recall (F1) | M | High | second |
| 7 | G. Interleaved default queue + confusion log | M | High | third |
| 8 | Fact bank growth to ~1,000 items from the EPUB (needs human review) | L | Very high | continuous |
| 9 | H. tree builder / numeric sprint / order game / 24 paccayas | L | High | third |
| 10 | I. Codanā scale-up | L | Medium | last |

## 4. Protocol

Targets are *planning figures*: 1,000–1,200 atomic items. Review load is an estimate (≈ 3–4 reviews per new item per
day at steady state, ~8–10 s each); calibrate it from the first week of real data.

**30-day (intensive, ~60–75 min/day)**
* Days 1–10: structure — new 40–45 items/day (taxonomy, counts, definitions, tetrads); recall in 3 short sessions; Quick classification + Tetrad recall daily.
* Days 11–20: add verses (cloze → typed), set-recall, interleaved queue; 1 contrast-set session; Codanā 2×/week.
* Days 21–30: no new items after day 24; mixed-chapter exams, order/graph games, timed sprints, Codanā; repair the confusion log.
* Daily shape: 20 min due reviews → 20 min new + immediate retrieval → 15 min applied game (tetrad/set/order) → 5 min error log.

**60-day (sustainable, ~35–45 min/day)**: same arc, new items 20–25/day, verses start in week 3, Codanā and 24-paccaya graph weeks 6–8, last 2 weeks review-only.

**Objective mastery criteria (all measured by the app, per learner)**
1. Retention: ≥ 85–90 % correct on items whose interval ≥ 14 days, in free-recall format.
2. Fluency: category + division of any of the 170 tiles in ≤ 3 s at ≥ 90 %; counts and groupings in ≤ 5 s.
3. Structure: tree builder reproduces the citta, cetasika and rūpa taxonomies with ≤ 2 errors, unaided.
4. Tetrad: ≥ 90 % on all four criteria across the 170 tiles (680 facts), forward and reverse.
5. Verses: a defined core set (e.g. the structural mūla verses, chosen by the teacher) recited with ≤ 1 token error; the full 1,395 are *not* a day-60 target.
6. Transfer: ≥ 80 % on a held-out mixed exam of unseen cases, plus Codanā diagnosis ≥ 75 %.
7. Calibration: high-confidence errors < 5 % of answers.

**Honest limits.** Spaced retrieval, interleaving and desirable difficulty are well supported in general learning
research, but the size of the effect for this particular treatise has not been measured here. Verbatim recall of all
1,395 verses plus the commentary in 30 days is not a realistic claim; the protocol targets full structural and
analytic command of the treatise and rapid recall of its core inventory, and the criteria above exist to test that
claim rather than assume it.
