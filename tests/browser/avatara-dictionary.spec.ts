import { expect, test } from "./coverage-fixture";

// The dictionary opens as a companion panel beside the Abhidhammāvatāra study
// view: the study overlay, its state and its URL stay put while words are looked up.
for (const size of [
  { name: "phone-360", width: 360, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 900 },
]) {
  test(`dictionary stays open over avatara study (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto("/index.html#/study-abhidhammavatara/quest");
    await page.waitForSelector(".av-vq");

    await page.click('.rail-btn[data-panel="dictionary"]');
    await expect(page.locator("#panel-dictionary")).toHaveClass(/active/);
    await expect(page.locator("#side-panel")).not.toHaveClass(/collapsed/);
    await expect(page.locator("#reader-avatara")).toHaveCSS("display", "flex");
    await expect(page.locator(".av-vq")).toHaveCount(1);
    expect(page.url()).toContain("#/study-abhidhammavatara/quest");

    await page.fill("#dict-search", "citta");
    await expect(page.locator("#dict-results")).toContainText("citta");

    // Closing the dictionary returns to the same study screen.
    await page.click('.rail-btn[data-panel="dictionary"]');
    await expect(page.locator("#side-panel")).toHaveClass(/collapsed/);
    await expect(page.locator("#reader-avatara")).toBeVisible();
    expect(page.url()).toContain("#/study-abhidhammavatara/quest");
  });
}
