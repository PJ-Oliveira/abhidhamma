import { expect, test, type Page } from "@playwright/test";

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
    await page.reload();
    await startReview(page);
    expect(await prompt(page)).not.toBe(first);
  });

  test("rating again keeps the card due in the short retry window and shows the review buttons", async ({ page }) => {
    await openStudy(page);
    const first = await prompt(page);
    await page.locator("[data-action='reveal-card']").click();
    await expect(page.locator("[data-rate]")).toHaveCount(4);
    await page.locator("[data-rate='1']").click();
    await page.waitForTimeout(600);
    await page.reload();
    await startReview(page);
    // retry in 10 minutes: not due yet, so the first card is a different one
    expect(await prompt(page)).not.toBe(first);
  });
});
