# Combinatória — Abhidhammic Synthesis: QA notes

Scope: `src/abhidhammavatara/synthesis-{view,engine,catalog,catalog-dhammas,types}.ts` + the
`.av-synth-*` / `.av-tile*` rules in `css/style.css`.

## Requests handled

| Request | Change |
|---|---|
| See Lakkhaṇa / Rasa / Paccupaṭṭhāna / Padaṭṭhāna of a block while it is on the canvas | New **four-border panel** placed directly under the canvas, in normal flow so it never covers a block (`[data-synth-edge-panel]`). Appears when the selected block is on the board, shows the four borders with full, untruncated text in pt/en/es, plus gloss + sabhāva-lakkhaṇa. Collapsible (`Hide` / `Show four borders`). Click a block to switch the panel to it. |
| Words cut off inside the Nibbāna block | Tile core no longer flex-shrinks (children were squeezed so lines were clipped half-way). Gloss wraps up to 4 lines instead of a one-line ellipsis; the low-priority sabhāva line moved to the panel/tooltip. Edge strips 22→26 px / 22→24 px. Full edge text stays in `title` + panel. |
| Canvas bigger to the left | `.av-workspace.is-wide` was capped at 1400 px and centred (dead gutters on wide screens) → `max-width: none`, 10 px left padding. Inventory column is fluid (`clamp(300px, 24vw, 380px)`), viewport height fluid (`clamp(540px, 72vh, 760px)`). |

## Bugs found and fixed

1. **`+ Canvas` could stack a block on top of another.** Spawn slot was derived from `placedTiles.length`; after removing a block the next slot was already occupied. → `findFreeSpawnSlot` (first free grid slot, outside every snap radius).
2. **`+ Canvas` ignored pan/zoom**, so the new block could appear off-screen. → slot origin is the visible top-left of the board.
3. **Blocks could be dragged/dropped outside the board** (negative or > 2400×1800) and become unreachable. → `clampToBoard` on every placement.
4. **Tile text clipped mid-line** (flex children shrank inside `.av-tile-core`). → `flex: 0 0 auto`.
5. **`inspectorTitle` copy existed in all 3 languages but was never rendered.** → shown as the inspector heading.
6. **Dead code** `seenRoots` in `detectSynthesisMilestones` (never populated) removed; unreachable `?? []` / null guards replaced by non-null assertions or annotated type-narrowing guards.
7. Edge panel must not start a canvas pan when pressed → excluded in the viewport `pointerdown`.

## Known limitations (not changed)

* Persisted boards keep the 220×160 tile geometry (changing it would silently break the bonds of saved boards).
* Side-edge labels are vertical single-line and still ellipsise on very long Pāli compounds; the full text is in the panel and in `title`.

## Tests added

* `tests/unit/abhidhammavatara_synthesis_view.test.ts` — panel (3 langs, toggle, selection, pan guard), CSS contract (wide workspace, fluid sizes, no one-line gloss, flex-shrink, mobile panel), spawn/clamp bugs, every pointer/drag/drop/zoom/filter/remove path, valid/invalid snaps on all four repulsion sides.
* `tests/unit/abhidhammavatara_synthesis_engine.test.ts` — snap geometry, every Nāma/Rūpa rule branch, host-less cluster, fallback verdict, graph/bond/cluster helpers, milestones.
* Existing `abhidhammavatara_synthesis.test.ts` and the integration flow are untouched and green.

Coverage of the five `synthesis-*.ts` files: **100 % statements / lines / functions** and 100 % branches.
Run: `npx vitest run tests/unit/abhidhammavatara_synthesis*.test.ts --coverage --coverage.include='src/abhidhammavatara/synthesis-*.ts'`

## Real-app responsive run (Playwright against the served app, Abhi-Avatāra → Synthesis)

4 blocks placed (Nibbāna, Mahākusala 1, Phassa, Pathavīdhātu) at: Galaxy A06 5G 360×800, phone landscape 800×360, iPad 820×1180, notebook 1366×768, MacBook 1440×900, desktop 1920×1080.
Checks per size: no horizontal page overflow, all 4 edge strips of every block rendered, no block core clipped, panel lists Top/Right/Bottom/Left with Lakkhaṇa/Rasa/Paccupaṭṭhāna/Padaṭṭhāna, panel not overlapping the canvas → all passed.

Found in that run and fixed:
* On phones the overlay panel covered the blocks' bottom borders → panel moved out of the canvas (normal flow).
* On ≤980 px the inventory list spilled out of its card (min-height 240 inside a capped pane) → list gets its own `max-height: 460px`, pane uncapped.

## Phase 2 — real-browser suite, accessibility, touch (`tests/browser/synthesis.spec.ts`)

Run: `npm run test:browser` (Chromium) · `BROWSERS=all npm run test:browser` (adds Firefox + WebKit, needs
`npx playwright install firefox webkit` — the download hosts are blocked in the cloud sandbox, so those two
projects are configured but **not yet executed**). Visual baselines: `tests/browser/__screenshots__/<platform>/`
(Linux/Chromium generated here; regenerate on macOS with `npm run test:browser -- --update-snapshots`).

Matrix: 8 viewports (320, Galaxy A06 360, 412, 768, 1024, 1366, MacBook 1440, 1920) × 3 languages — no page overflow,
4 non-empty edge strips per block, first block fully inside the canvas, no clipped block text, panel in flow under the
canvas, translated labels, no panel overflow; WCAG 2.5.8 target size; axe (WCAG 2.1 A/AA) per language; real mouse
drag-and-drop, bond, repulsion, pan, zoom clamp, centre; keyboard-only flows; reload persistence; CDP touch swipe.

Found and fixed in this phase
* **Blocks were not operable by keyboard / invisible to assistive tech** → blocks, inventory cards and the canvas are focusable with labels; Arrow = move 24 px, Shift+Arrow = one block (can complete a bond), Enter/Space = show borders, Delete/Backspace = remove; arrows on the canvas pan; visible focus ring; hint line in pt/en/es.
* **Touch swipes over the canvas could not scroll the page** (`touch-action: none`) → `pan-y` on coarse pointers; blocks stay draggable.
* **First block did not fit a 320 px phone canvas** → `+ Canvas` auto-fits zoom (min 65 %).
* **Tap targets under 24 px** (remove ×, Hide, + Canvas) → 24 px minimum.
* Clipped text in dense blocks after the larger × → tuned gloss/pali clamps.

## Phase 3 — Challenge mode (learning games, step 2 of the study plan)

New `Study mode` switch on the Synthesis tab: **Free canvas | Challenge mode**.
* `synthesis-challenge.ts` (engine) + `synthesis-challenge-view.ts` (UI). All answer keys are computed by the same
  `evaluateEdgeCompatibility` that judges the canvas, so quiz and doctrine can never disagree.
* **Concomitance (sampayoga, Ch. 2–3):** a random citta of the 89; tick which of 8 cetasikas can co-arise. Per-option explanation from the engine; score 100 = perfect, wrong picks cancel right ones.
* **Border match (Ch. 3, 10, 11):** two touching borders (Pāli label shown) → compatible or not; verdict + rule explained. Balanced ≈50/50, covers ≥7 of the 13 rule codes incl. Nibbāna and nāma × rūpa.
* Score / streak / best streak / answered / accuracy are now **persisted** (see Phase 4).
* Tests: `abhidhammavatara_synthesis_challenge.test.ts` (400/500-seed invariants, scoring, degenerate RNG, view flows in pt/en/es) and 3 languages × 8 sizes + axe + keyboard in the Playwright suite. All 5+2 `synthesis-*.ts` files at 100 %.
* Found while building: mode-switch buttons measured mid-transition by axe (contrast) → `transition: none`, explicit `.is-active:hover`.

## Phase 4 — persisted scoreboard + quick classification (study plan steps 1–2)

* **Scoreboard persistence.** `AvataraSynthesisProgress.challenge?: ChallengeStats` (`streak`, `bestStreak`, per-kind `answered/correct/score`). Optional, so old saves load unchanged. `sanitizeChallengeStats` normalises untrusted data (floors, clamps ≥ 0, `correct ≤ answered`, `best ≥ streak`); `mergeAvataraProgress` keeps counters at the max of both devices and the streak of the newer one. The view receives stats + an `onStats` callback and never owns the score.
* **Bug found while wiring it:** `commitPlacement` built the progress object literal field by field, so any new field (here `challenge`) was silently dropped on the next canvas edit → now spreads `...progress`. Covered by a test that answers a challenge, edits the canvas and checks the scoreboard survives.
* **Quick classification (new kind).** A Pāli name (code hidden on purpose) → pick the category (citta / cetasika / rūpa / Nibbāna) → pick the division. Score 20 (category) + 40 (division); a hint (shows the gloss) halves it; a wrong category ends the round; a single-division category (Nibbāna) skips step 2. Feedback shows the correct path and the sabhāva-lakkhaṇa. Nibbāna is drawn rarely (5 %). Every one of the 170 tiles' divisions is verified to be offered by the step-2 options in all 3 languages.
* Tests: `abhidhammavatara_synthesis_scoreboard.test.ts` (19) + Playwright (3 languages × 8 sizes, axe, keyboard, reload persistence). All `synthesis-*.ts` files at 100 % statements/branches/functions/lines.
* Not done yet from the study plan: vīthi/sequence ordering, unlockable meditation trail (Ch. 14–23), graph of the 24 conditions, verse citations in the feedback (needs a tile→verse table from the EPUB).

## Phase 5 — Verse Quest (gamified verse memorisation)

New tab `🏆 Verse Quest` (route `#/study-abhidhammavatara/quest`). Design and mechanics: `docs/PLANO_5_MESES.md` §6.
* Data: `scripts/build_verse_bank.py` extracts vv. 1–1416 from the Mūla segments (stops where the appended treatises restart the numbering at 1; strips inline `<b>` markup without splitting words — an early bug produced "naya mekavidhādikaṃ"). Bank is loaded lazily and cached by the service worker.
* Engine `verse-quest-engine.ts` (100 % statements/branches/functions/lines): LCS-aligned, diacritic-tolerant typed evaluation; 5-exercise ladder; spaced scheduling; XP/level/combo; daily goal + streak; badges; chapter stars; boss sessions; sanitise/merge for backups.
* View `verse-quest-view.ts` (100 %): home map, play, feedback with word diff, summary; pt/en/es.
* Bugs found while building: (1) `ui.ts` retried a failed verse-bank fetch inside every render → infinite async loop; retry now only on a new visit to the tab. (2) Shown words lost their punctuation in exercises 3–5; the original punctuation is now kept for displayed words. (3) A failed boss attempt can lower verse levels and re-lock the boss — kept on purpose (answers are real recalls), covered by a test.
* Tests: 46 unit (engine + view), 4 integration (tab, lazy load, persistence, failed/malformed bank, backup), Playwright `tests/browser/verse-quest.spec.ts` (8 sizes × 3 languages, axe on home/exercise/feedback, full 12-question session with reload persistence, free recall with and without diacritics, keyboard).
* Not verified: Firefox/WebKit; the Pāli text itself (automatic extraction, needs a human proofread); real-device touch.

