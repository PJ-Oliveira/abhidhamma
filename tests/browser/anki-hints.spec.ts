import type { Page } from "@playwright/test";
import { expect, test } from "./coverage-fixture";

type Lang = "pt" | "en" | "es";

const SIZES = [
  { name: "galaxy-a06-5g", width: 360, height: 800, touch: true },
  { name: "small-phone-320", width: 320, height: 640, touch: true },
  { name: "large-phone-412", width: 412, height: 915, touch: true },
  { name: "tablet-768", width: 768, height: 1024, touch: true },
  { name: "tablet-landscape-1024", width: 1024, height: 768, touch: true },
  { name: "notebook-1366", width: 1366, height: 768, touch: false },
  { name: "macbook-1440", width: 1440, height: 900, touch: false },
  { name: "desktop-1920", width: 1920, height: 1080, touch: false },
] as const;
const LANGS: readonly Lang[] = ["pt", "en", "es"];

async function openChapterZero(page: Page, lang: Lang): Promise<void> {
  await page.addInitScript((l) => {
    localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: l, uiLang: l }));
  }, lang);
  await page.goto("/index.html#/study-abhidhammavatara/anki");
  await page.waitForSelector(".av-anki");
  await page.waitForSelector('[data-anki-start="0"]');
  await page.locator('[data-anki-start="0"]').click();
  await page.waitForSelector(".av-anki-pali");
}

const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`anki key-word hints ${size.name} (${size.width}×${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 800 });

    for (const lang of LANGS) {
      test(`[${lang}] hints sit inside the screen, above the reveal button, and stay readable`, async ({ page }) => {
        const problems: string[] = [];
        page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
        page.on("console", (m) => {
          // playwright.config blocks service workers, so the app's own registration always logs this one line.
          if (m.type() === "error" && !m.text().includes("Service Worker registration failed")) problems.push(`console: ${m.text()}`);
        });
        await openChapterZero(page, lang);

        // No horizontal scrolling anywhere on the page.
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);

        // The first prologue card has hints (chapter 0 is hand-curated).
        const box = page.locator(".av-anki-hints");
        await expect(box).toBeVisible();
        const items = page.locator(".av-anki-hints li");
        expect(await items.count()).toBeGreaterThanOrEqual(1);

        // The hint box fits the viewport horizontally and its items are not clipped.
        // The screen redraws while its data arrives, so a box is read again until it belongs to the element shown.
        await expect(async () => {
          const geometry = await box.boundingBox();
          expect(geometry).not.toBeNull();
          expect(geometry!.x).toBeGreaterThanOrEqual(0);
          expect(geometry!.x + geometry!.width).toBeLessThanOrEqual(size.width + 0.5);
        }).toPass();
        const clipped = await items.evaluateAll((els) =>
          els.map((e) => (e as HTMLElement).scrollWidth - (e as HTMLElement).clientWidth)
        );
        expect(Math.max(...clipped)).toBeLessThanOrEqual(1);

        // Each hint shows the Pāli word and a gloss in the chosen language.
        const word = page.locator(".av-anki-hint-word").first();
        await expect(word).toHaveAttribute("lang", "pi");
        expect((await word.textContent())!.trim().length).toBeGreaterThan(1);
        const gloss = (await page.locator(".av-anki-hint-gloss").first().textContent())!.trim();
        expect(gloss.length).toBeGreaterThan(1);

        // Hints come before the reveal button, and remain visible after the translation is shown.
        const reveal = page.locator("[data-anki-reveal]");
        await expect(reveal).toBeVisible();
        await expect(async () => {
          const hintsY = (await box.boundingBox())!.y;
          const revealY = (await reveal.boundingBox())!.y;
          expect(hintsY).toBeLessThan(revealY);
        }).toPass();
        expect(await reveal.evaluate((e) => (e as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(36);

        await reveal.click();
        await expect(page.locator(".av-anki-translation")).toBeVisible();
        await expect(box).toBeVisible();
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
        expect(problems).toEqual([]);
      });
    }
  });
}
