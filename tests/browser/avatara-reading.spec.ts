import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./coverage-fixture";

// Verse Quest · Read & understand: word-by-word meanings and the chapter skeleton, on phone to desktop.
for (const size of [
  { name: "phone-360", width: 360, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 },
]) {
  test(`read & understand chapter 3 (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.addInitScript(() => localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: "pt", uiLang: "pt" })));
    await page.goto("/index.html#/study-abhidhammavatara/quest");
    await page.click('[data-vq-read="3"]');
    await expect(page.locator(".av-rd-tree")).toBeVisible();
    await expect(page.locator("[data-rd-verse]")).toHaveCount(38);

    await page.click('.av-rd-tree [data-rd-goto="101"]');
    const card = page.locator('[data-rd-verse="101"]');
    await expect(card.locator(".av-rd-cue")).toContainText("7 + 6 × 2 = 19");
    await expect(card.locator(".av-rd-tile.is-named")).toHaveCount(19);
    await expect(card.locator('[data-rd-word="ekūnavīsati"] .av-rd-gloss')).toContainText("20 − 1");

    // Word-by-word off: meanings hide until a word is tapped.
    await page.click("[data-rd-interlinear]");
    const gloss = card.locator('[data-rd-word="yugaḷā"] .av-rd-gloss');
    await expect(gloss).toBeHidden();
    await card.locator('[data-rd-word="yugaḷā"]').click();
    await expect(gloss).toBeVisible();

    await card.locator("[data-rd-tr]").click();
    await expect(card.locator("[data-rd-trtext]")).toContainText("dezenove");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test("read & understand has no serious accessibility violations", async ({ page }) => {
  await page.goto("/index.html#/study-abhidhammavatara/quest");
  await page.click('[data-vq-read="3"]');
  await expect(page.locator(".av-rd-tree")).toBeVisible();
  const res = await new AxeBuilder({ page }).include(".av-vq").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(res.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
