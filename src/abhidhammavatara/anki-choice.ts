import type { AvataraLang } from "./types.js";
import type { AvataraAnkiCard, AvataraAnkiDeck } from "./anki-engine.js";

/** Four translations to pick from: `correct` is the index of the right one in `options`. */
export interface AvataraAnkiChoice {
  readonly correct: number;
  readonly options: readonly string[];
}

/** How many wrong translations are offered next to the right one. */
export const CHOICE_DISTRACTORS = 3;

/** Distractors are drawn from this many nearest candidates, so the choice stays a real comparison. */
const NEAREST_POOL = 12;

/** Mulberry32: a small seeded generator, so a card always shows the same four options. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rnd: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Closer means: same chapter first, then similar length, then nearby verse numbers. */
function distance(card: AvataraAnkiCard, other: AvataraAnkiCard): number {
  const chapter = card.chapter === other.chapter ? 0 : 1;
  return chapter * 1e9 + Math.abs(card.words - other.words) * 1e4 + Math.abs(card.n - other.n);
}

/**
 * Builds the four-option question for one verse: its own translation plus wrong translations taken
 * from the nearest verses. Deterministic for a given card, so redrawing the screen never reshuffles it.
 */
export function buildAvataraChoice(
  deck: AvataraAnkiDeck,
  card: AvataraAnkiCard,
  lang: AvataraLang,
  rnd: () => number = seededRandom(card.n)
): AvataraAnkiChoice {
  const right = card.tr[lang];
  const seen = new Set<string>([right]);
  const near: string[] = [];
  const ranked = deck.cards
    .filter((c) => c.n !== card.n)
    .slice()
    .sort((a, b) => distance(card, a) - distance(card, b) || a.n - b.n);
  for (const other of ranked) {
    if (near.length >= NEAREST_POOL) break;
    const text = other.tr[lang];
    if (!text || seen.has(text)) continue;
    seen.add(text);
    near.push(text);
  }
  const wrong = shuffled(near, rnd).slice(0, CHOICE_DISTRACTORS);
  const options = shuffled([right, ...wrong], rnd);
  return { correct: options.indexOf(right), options };
}
