import type { Page } from "@playwright/test";
import { expect, test } from "./coverage-fixture";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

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

const BANK = JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")).verses as {
  n: number; c: number; p: string[]; t: Record<Lang, string>;
}[];
const wordsOf = (line: string): string[] => line.split(/\s+/).map((w) => w.replace(/[;,.:!?()"'’“”‘—–-]+/g, "")).filter(Boolean);
const verseWords = (n: number): string[] => BANK.find((v) => v.n === n)!.p.flatMap(wordsOf);

async function openQuest(page: Page, lang: Lang): Promise<void> {
  await page.addInitScript((l) => {
    localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: l, uiLang: l }));
  }, lang);
  await page.goto("/index.html#/study-abhidhammavatara/quest");
  await page.waitForSelector(".av-vq");
  await page.waitForSelector("[data-vq-chapter-card]");
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const size of SIZES) {
  test.describe(`verse quest ${size.name} (${size.width}×${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch && size.width < 800 });
    for (const lang of LANGS) {
      test(`[${lang}] home and the first exercise fit without overflow or clipping`, async ({ page }) => {
        await openQuest(page, lang);
        expect(await noOverflow(page)).toBeLessThanOrEqual(0);
        await expect(page.locator("[data-vq-chapter-card]")).toHaveCount(25);
        const cards = await page.locator(".av-vq-chapter").evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth));
        expect(Math.max(...cards)).toBeLessThanOrEqual(0);
        const sizes = await page.locator(".av-vq-chactions .av-btn").evaluateAll((els) =>
          els.map((e) => Math.min((e as HTMLElement).offsetWidth, (e as HTMLElement).offsetHeight))
        );
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);

        await page.locator("[data-vq-start]").click();
        await expect(page.locator(".av-vq-play")).toBeVisible();
        expect(await noOverflow(page)).toBeLessThanOrEqual(0);
        const verse = page.locator(".av-vq-verse").first();
        await expect(verse).toBeVisible();
        expect(await verse.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
        const optionHeights = await page.locator("[data-vq-meaning]").evaluateAll((els) => els.map((e) => (e as HTMLElement).offsetHeight));
        expect(optionHeights).toHaveLength(4);
        expect(Math.min(...optionHeights)).toBeGreaterThanOrEqual(40);
        // answer, feedback, no overflow
        await page.locator("[data-vq-meaning]").first().click();
        await expect(page.locator("[data-vq-feedback]")).toBeVisible();
        expect(await noOverflow(page)).toBeLessThanOrEqual(0);
      });
    }
  });
}

test.describe("verse quest — accessibility", () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  for (const lang of LANGS) {
    test(`[${lang}] axe: no serious or critical violations (home, exercise, feedback)`, async ({ page }) => {
      await openQuest(page, lang);
      const scan = () => new AxeBuilder({ page }).include(".av-vq").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const bad = async () => (await scan()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`);
      expect(await bad()).toEqual([]);
      await page.locator("[data-vq-start]").click();
      expect(await bad()).toEqual([]);
      await page.locator("[data-vq-meaning]").first().click();
      expect(await bad()).toEqual([]);
    });
  }
});

test.describe("verse quest — playing", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("a full session by mouse and keyboard: XP, streak, persistence after reload", async ({ page }) => {
    await openQuest(page, "en");
    await page.locator("[data-vq-start]").click();
    // exercise 1 for verses 1…12: pick the right translation each time (known from the bank)
    for (let i = 0; i < 12; i++) {
      const n = Number(await page.locator("[data-vq-verse]").getAttribute("data-vq-verse"));
      const right = BANK.find((v) => v.n === n)!.t.en;
      await page.locator("[data-vq-meaning]", { hasText: right }).first().click();
      await expect(page.locator("[data-vq-feedback]")).toContainText("Correct!");
      await page.locator("[data-vq-next]").click();
    }
    await expect(page.locator(".av-vq-summary")).toBeVisible();
    await expect(page.locator("[data-vq-summary-score]")).toHaveText("12 of 12 correct");
    await page.locator("[data-vq-home]").click();
    const xp = Number(await page.locator("[data-vq-xp]").innerText());
    expect(xp).toBeGreaterThan(100); // 12 answers with a growing combo + the 50 XP daily goal
    await expect(page.locator("[data-vq-streak]")).toHaveText("1");
    await page.waitForTimeout(600);
    await page.reload();
    await page.waitForSelector("[data-vq-chapter-card]");
    expect(Number(await page.locator("[data-vq-xp]").innerText())).toBe(xp);
  });

  test("give-up path and keyboard-only continue", async ({ page }) => {
    await openQuest(page, "en");
    await page.locator("[data-vq-train='0']").click();
    // chapter training: give up on the first question, then use the keyboard to continue
    await page.locator("[data-vq-giveup]").click();
    await expect(page.locator("[data-vq-feedback]")).toContainText("Not yet.");
    await expect(page.locator("[data-vq-feedback] .av-vq-verse")).toBeVisible();
    // The focused button is gone from the page: focus moves to "next" by itself.
    await expect(page.locator("[data-vq-next]")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-vq-step]")).toContainText("Question 2");
  });

  test("a seeded learner reaches the typed exercises: free recall with and without diacritics", async ({ page }) => {
    const now = Date.now();
    const st = (level: number) => ({ level, intervalDays: 3, dueAt: now - 60_000, lapses: 0, attempts: 3, correct: 3, lastAt: now - 86_400_000 });
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const quest = {
      xp: 0, streakDays: 0, bestStreakDays: 0, lastDay: "", goal: 12,
      daily: { day, practiced: 0, newStarted: 99, xp: 0, goalMet: false },
      verses: { "1": st(2), "2": st(3), "3": st(4) },
      badges: [], bossWins: [], bestCombo: 0, totalAnswers: 0, totalCorrect: 0,
    };
    await page.addInitScript(() => {
      localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: "en", uiLang: "en" }));
    });
    // The progress store is IndexedDB-backed; seed through the app's own import path instead of storage internals.
    await page.goto("/index.html#/study-abhidhammavatara/quest");
    await page.waitForSelector("[data-vq-chapter-card]");
    const backup = {
      schemaVersion: 1, module: "study-abhidhammavatara", updatedAt: now, readUnitIds: [], cardStates: {},
      studyStats: { totalReviews: 0, reviewedToday: 0, correctToday: 0, streakDays: 0, lastStudyDate: "" },
      notes: {}, game: { records: {}, modeStats: {}, missedQueue: [], recentSessions: [] }, verseQuest: quest,
    };
    await page.setInputFiles("[data-import-file]", { name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
    await page.waitForSelector("[data-vq-start]:not([disabled])");
    await page.locator("[data-vq-start]").click();

    // verse 1 is the most overdue tie → text order: exercise 3 (verse 1 was at level 2), 4 (verse 2), 5 (verse 3)
    const sequence: number[] = [];
    for (let i = 0; i < 3; i++) {
      const n = Number(await page.locator("[data-vq-verse]").getAttribute("data-vq-verse"));
      sequence.push(n);
      const words = verseWords(n);
      const level = Number((await page.locator(".av-vq-head .av-badge").nth(1).innerText()).charAt(0));
      if (level === 3) {
        const blanks = page.locator("[data-vq-blank]");
        const count = await blanks.count();
        for (let b = 0; b < count; b++) {
          const idx = Number(await blanks.nth(b).getAttribute("data-vq-blank"));
          await blanks.nth(b).fill(words[idx]!.normalize("NFD").replace(/[̀-ͯ]/g, "")); // no diacritics
        }
        await page.locator("[data-vq-check]").click();
        await expect(page.locator("[data-vq-feedback]")).toContainText("Correct!");
        await expect(page.locator("[data-vq-feedback]")).toContainText("Accepted without diacritics");
      } else {
        const firstLine = wordsOf(BANK.find((v) => v.n === n)!.p[0]!).length;
        await page.locator("[data-vq-typed]").fill(words.slice(level === 4 ? firstLine : 1).join(" "));
        await page.locator("[data-vq-check]").click();
        await expect(page.locator("[data-vq-feedback]")).toContainText("Correct!");
      }
      await page.locator("[data-vq-next]").click();
    }
    expect(sequence).toHaveLength(3);
    await expect(page.locator(".av-vq-summary")).toBeVisible();
    await expect(page.locator("[data-vq-summary-score]")).toHaveText("3 of 3 correct");
  });
});

test.describe("verse quest — calibration, four criteria, checkpoints", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("confidence buttons, four-criteria session by choice, checkpoint locked on a fresh learner", async ({ page }) => {
    await openQuest(page, "en");
    await expect(page.locator("[data-vq-checkpoint='A']")).toBeDisabled();
    await expect(page.locator("[data-vq-checkpoint='B']")).toBeDisabled();
    await page.locator("[data-vq-start]").click();
    await page.locator('[data-vq-conf="sure"]').click();
    await expect(page.locator('[data-vq-conf="sure"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-vq-conf="unsure"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator("[data-vq-meaning]").first().click();
    await expect(page.locator("[data-vq-feedback]")).toBeVisible();
    await expect(page.locator("[data-vq-conf]")).toHaveCount(0);
    await page.locator("[data-vq-next]").click();
    await page.reload();
    await page.waitForSelector("[data-vq-tetrad]");
    await page.locator("[data-vq-tetrad]").click();
    await expect(page.locator("[data-tt-choice]")).toHaveCount(4);
    await page.locator("[data-tt-choice]").first().click();
    await expect(page.locator("[data-tt-feedback]")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("axe on the four-criteria screen (pt)", async ({ page }) => {
    await openQuest(page, "pt");
    await page.locator("[data-vq-tetrad]").click();
    const res = await new AxeBuilder({ page }).include(".av-vq").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(res.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
