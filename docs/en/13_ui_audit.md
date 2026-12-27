# Live UI audit (27 December 2026)

The built site was driven in Chromium to look for faults in the interface. Faults found were fixed and, where a test can hold them, covered by one.

## Method

1. **Explorer.** A script opens 24 starting addresses, clicks each kind of control, follows every new screen up to four steps deep and saves two screenshots of each state (scrollers at the top and at the end). On each state it checks for:
   - sideways overflow, clipped text, text drawn over text;
   - controls covered by another element, or reached by the keyboard but not visible;
   - controls without a name or smaller than 24 px;
   - values such as `undefined` or `NaN`, script errors and failed requests.
2. **Page sweep.** All 161 pages of all texts at 320 px wide, font 28, Portuguese: no sideways overflow, no errors.
3. **Visual review** of contact sheets made from the screenshots. This was a sample: heuristics covered every state, eyes did not.

| Size | Language | Stands for |
|---|---|---|
| 320 × 568 | Portuguese | small phone |
| 390 × 844 | English | phone |
| 844 × 390 | English | phone held sideways |
| 768 × 1024 | Spanish | tablet |
| 1280 × 720 | English | laptop |
| 1920 × 1080 | Portuguese | large screen |

Limits: one browser engine (Chromium), no real touch device, no screen reader. A control of one kind (for example, one of 500 tree rows) is tried from two places, not from all. On the largest screens and sideways the run stops at a fixed number of states.

## Faults found and fixed

| Where | Fault | Fix |
|---|---|---|
| Short screens (phone sideways, low windows) | The icon bar was taller than the screen. The last buttons were off screen, and focusing one shifted the whole page. | The bar scrolls by itself and is tighter below 560 px of height. |
| Desktop, side panel closed | The hidden panel still took the keyboard focus. | A closed panel is hidden from the Tab key too. |
| Tablet, 601–860 px | The Debate button sat 68 px up, over the text, to clear a bottom bar that only phones have. | The raised position applies up to 600 px. |
| Phone | The Debate button floated over the end of side-panel lists and the study area. | Both now end above the button. |
| Desktop | The support card covered text and could not be closed. | Close button; the browser remembers the choice. |
| Phone, Mnemonic Lab | The heading button was cut off with "…". | Its short label is now short. |
| Portuguese and Spanish | The study area title stayed in English. | Translated. |
| Small targets | Bookmark star (21 px), "Clear selection" (17 px), words in Read & understand (23 px), export and auto-align checkboxes (13 px). | At least 24 px, or a 20 px box inside a 24 px label. |

Tests: `tests/e2e/floating-elements.e2e.ts`.

## Reported by the explorer and left as they are

| Report | Reason |
|---|---|
| Page controls "covered" while a side panel or the debate is open | A layer the reader opened is meant to cover what is behind it. |
| Block edge text in Combinatorics is cut with "…" | By design; the full text is in the block details. |
| Settings checkboxes are 20 px | The whole row is the target. |
| Tabs such as "Jogo (Game)" mix two languages | Deliberate naming; change it if unwanted. |
