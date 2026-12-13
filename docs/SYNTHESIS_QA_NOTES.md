# Combinatória — Abhidhammic Synthesis: QA notes

Scope: `src/abhidhammavatara/synthesis-{view,engine,catalog,catalog-dhammas,types}.ts` + the
`.av-synth-*` / `.av-tile*` rules in `css/style.css`.

## Requests handled

| Request | Change |
|---|---|
| See Lakkhaṇa / Rasa / Paccupaṭṭhāna / Padaṭṭhāna of a block while it is on the canvas | New **four-border panel** docked inside the canvas viewport (`[data-synth-edge-panel]`). Appears when the selected block is on the board, shows the four borders with full, untruncated text in pt/en/es, plus gloss + sabhāva-lakkhaṇa. Collapsible (`Hide` / `Show four borders`). Click a block to switch the panel to it. |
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
