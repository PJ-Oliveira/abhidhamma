import type { Page } from "@playwright/test";
import { expect, test } from "./coverage-fixture";

async function openStudy(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: "en", uiLang: "en" }));
  });
  await page.goto("/index.html#/study-abhidhammavatara/study");
  await startReview(page);
}

async function startReview(page: Page): Promise<void> {
  await page.locator("[data-action='start-global-srs']").click();
  await page.waitForSelector("[data-action='reveal-card']");
}

type SavedCard = { cardId: string; level: number; intervalDays: number; dueAt: number; lastReviewAt: number; lapses: number };

/** The cards that have been reviewed, read from the snapshot the app saves locally. */
async function reviewedCards(page: Page): Promise<SavedCard[]> {
  return page.evaluate(() => {
    const raw = localStorage.getItem("abhidhammavatara.snapshot.fallback.v1");
    if (!raw) return [];
    const states = JSON.parse(raw).cardStates as Record<string, SavedCard>;
    return Object.values(states).filter((c) => c.lastReviewAt > 0);
  });
}

const DAY = 86_400_000;
const MINUTE = 60_000;

const prompt = (page: Page) => page.locator(".av-srs-prompt").first().innerText();

test.describe("study cards on the shared ladder", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("rating a card moves to the next card and the rated card stays off the queue after reload", async ({ page }) => {
    await openStudy(page);
    const first = await prompt(page);

    await page.locator("[data-action='reveal-card']").click();
    await page.locator("[data-rate='3']").click();

    await expect(page.locator(".av-srs-prompt").first()).not.toHaveText(first);
    const second = await prompt(page);
    expect(second).not.toBe(first);

    await page.waitForTimeout(600);
    const saved = await reviewedCards(page);
    expect(saved).toHaveLength(1);
    // "Good" from a new card goes to ladder level 4: a 7-day interval
    expect(saved[0]!.level).toBe(4);
    expect(saved[0]!.intervalDays).toBe(7);
    expect(saved[0]!.dueAt - saved[0]!.lastReviewAt).toBe(7 * DAY);

    await page.reload();
    await startReview(page);
    expect(await prompt(page)).not.toBe(first);
  });

  test("rating again sends the card back to the 10-minute retry window", async ({ page }) => {
    await openStudy(page);
    await page.locator("[data-action='reveal-card']").click();
    await expect(page.locator("[data-rate]")).toHaveCount(4);
    await page.locator("[data-rate='1']").click();
    await page.waitForTimeout(600);

    const saved = await reviewedCards(page);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.level).toBe(0);
    expect(saved[0]!.intervalDays).toBe(0);
    expect(saved[0]!.lapses).toBe(1);
    const wait = saved[0]!.dueAt - saved[0]!.lastReviewAt;
    expect(wait).toBeGreaterThanOrEqual(10 * MINUTE - 1000);
    expect(wait).toBeLessThanOrEqual(10 * MINUTE + 1000);
    expect(wait).toBeLessThan(DAY);
  });
});
