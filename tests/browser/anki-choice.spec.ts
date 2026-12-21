import type { Page } from "@playwright/test";
import { expect, test } from "./coverage-fixture";

const SIZES = [
  { name: "galaxy-a06-5g", width: 360, height: 800, touch: true },
  { name: "tablet-768", width: 768, height: 1024, touch: true },
  { name: "notebook-1366", width: 1366, height: 768, touch: false },
  { name: "desktop-1920", width: 1920, height: 1080, touch: false },
] as const;

async function openChapterZero(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: "pt", uiLang: "pt" }));
  });
  await page.goto("/index.html#/study-abhidhammavatara/anki");
  await page.waitForSelector('[data-anki-start="0"]');
  await page.locator('[data-anki-mode="choice"]').click();
  await page.locator('[data-anki-start="0"]').click();
  await page.waitForSelector(".av-anki-choices");
}

const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`anki choice game ${size.name} (${size.width}×${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 800 });

    test("shows four options that fit the screen, and a right answer is marked Good", async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
      await openChapterZero(page);
      const options = page.locator(".av-anki-choice");
      await expect(options).toHaveCount(4);
      for (let i = 0; i < 4; i++) {
        const box = await options.nth(i).boundingBox();
        expect(box, `option ${i} is laid out`).not.toBeNull();
        expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1);
      }
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
      const correct = await page.locator(".av-anki-choices [data-anki-correct]").first().getAttribute("data-anki-correct");
      await page.locator(`[data-anki-choice="${correct}"]`).click();
      await expect(page.locator(".av-anki-choice-result.is-right")).toBeVisible();
      await expect(page.locator(".av-anki-choice.is-correct")).toHaveCount(1);
      await expect(page.locator("[data-anki-next]")).toBeVisible();
      expect(problems).toEqual([]);
    });

    test("a wrong answer marks the chosen option and shows the right one", async ({ page }) => {
      await openChapterZero(page);
      const correct = await page.locator(".av-anki-choices [data-anki-correct]").first().getAttribute("data-anki-correct");
      const wrong = correct === "0" ? "1" : "0";
      await page.locator(`[data-anki-choice="${wrong}"]`).click();
      await expect(page.locator(".av-anki-choice-result.is-wrong")).toBeVisible();
      await expect(page.locator(".av-anki-choice.is-wrong")).toHaveCount(1);
      await expect(page.locator(".av-anki-choice.is-correct")).toHaveCount(1);
    });

    test("a Pāli word shows its synonyms on hover, inside the screen", async ({ page }) => {
      await openChapterZero(page);
      const word = page.locator(".av-anki-pali .pali-word:has(.pali-alts)").first();
      await expect(word).toBeVisible();
      await word.hover();
      const alts = word.locator(".pali-alts");
      await expect(alts).toBeVisible();
      const box = await alts.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(size.width + 1);
      const text = (await alts.textContent())!;
      expect(text.split(" · ").length).toBeGreaterThanOrEqual(2);
      expect(text.split(" · ").length).toBeLessThanOrEqual(3);
    });
  });
}
