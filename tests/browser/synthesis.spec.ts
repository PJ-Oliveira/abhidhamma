import type { Page } from "@playwright/test";
import { expect, test } from "./coverage-fixture";
import AxeBuilder from "@axe-core/playwright";

type Lang = "pt" | "en" | "es";

/** Real-world widths: Galaxy A06 5G (360), small phone, large phone, tablet portrait/landscape, notebook, MacBook, desktop. */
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
const TILES = ["nb_01", "ci_01", "ct_01", "rp_01"] as const;

const EDGE_WORDS: Record<Lang, [string, string, string, string]> = {
  en: ["Top Border — Lakkhaṇa (Characteristic)", "Right Border — Rasa (Function)", "Bottom Border — Paccupaṭṭhāna (Manifestation)", "Left Border — Padaṭṭhāna (Proximate Cause)"],
  pt: ["Borda Superior — Lakkhaṇa (Característica)", "Borda Direita — Rasa (Função)", "Borda Inferior — Paccupaṭṭhāna (Manifestação)", "Borda Esquerda — Padaṭṭhāna (Causa Próxima)"],
  es: ["Borde", "Borde", "Borde", "Borde"],
};

async function openSynthesis(page: Page, lang: Lang, tiles: readonly string[] = TILES): Promise<void> {
  await page.addInitScript((l) => {
    localStorage.setItem("atp.settings.v1", JSON.stringify({ translationLang: l, uiLang: l }));
  }, lang);
  await page.goto("/index.html#/study-abhidhammavatara/synthesis");
  await page.waitForSelector(".av-synth-shell");
  for (const id of tiles) await page.locator(`[data-add-tile="${id}"]`).click();
  if (tiles.length) await page.waitForSelector("[data-synth-edge-panel]");
}

for (const size of SIZES) {
  test.describe(`responsive ${size.name} (${size.width}×${size.height})`, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.touch && size.width < 800,
      deviceScaleFactor: size.touch ? 2 : 1,
    });

    for (const lang of LANGS) {
      test(`[${lang}] layout, four borders and panel`, async ({ page }) => {
        await openSynthesis(page, lang);

        // 1. no horizontal overflow of the page
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);

        // 2. canvas is as wide as the layout allows (no dead gutter): left edge within the rail width
        const vp = await page.locator("[data-synth-viewport]").boundingBox();
        expect(vp!.width).toBeGreaterThan(Math.min(240, size.width * 0.6));

        // 3. every block renders four non-empty edge strips; first block fully inside the canvas
        const tiles = page.locator(".av-tile");
        await expect(tiles).toHaveCount(TILES.length);
        for (let i = 0; i < TILES.length; i++) {
          for (const side of ["top", "right", "bottom", "left"]) {
            const box = await tiles.nth(i).locator(`.av-tile-edge-${side}`).boundingBox();
            expect(box!.width, `${side} width`).toBeGreaterThan(8);
            expect(box!.height, `${side} height`).toBeGreaterThan(8);
          }
        }
        const first = await tiles.first().boundingBox();
        expect(first!.x).toBeGreaterThanOrEqual(vp!.x - 1);
        expect(first!.x + first!.width).toBeLessThanOrEqual(vp!.x + vp!.width + 1);

        // 4. nothing inside a block's core is clipped mid-line
        const clipped = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>(".av-tile-core")].filter((c) => c.scrollHeight > c.clientHeight + 1).length
        );
        expect(clipped).toBe(0);

        // 5. panel: 4 distinct rows, translated, in normal flow below the canvas, no overflow
        const panel = page.locator("[data-synth-edge-panel]");
        for (const side of ["top", "right", "bottom", "left"]) await expect(panel.locator(`[data-edge-row="${side}"]`)).toBeVisible();
        const txt = (await panel.innerText()).replace(/\s+/g, " ");
        if (lang !== "es") EDGE_WORDS[lang].forEach((w) => expect(txt).toContain(w));
        else expect(txt).toMatch(/Borde (Superior|Derecho|Inferior|Izquierdo)/);
        const pb = await panel.boundingBox();
        expect(pb!.y).toBeGreaterThanOrEqual(vp!.y + vp!.height - 1);
        const panelOverflow = await panel.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(panelOverflow).toBeLessThanOrEqual(0);
        expect(pb!.x + pb!.width).toBeLessThanOrEqual(size.width + 1);
      });
    }

    test("touch targets are at least 24×24 CSS px (WCAG 2.5.8)", async ({ page }) => {
      await openSynthesis(page, "en");
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".av-synth-shell button, .av-synth-shell select, .av-synth-shell input")]
          .filter((el) => el.offsetParent !== null)
          // layout size (offsetWidth) is the CSS size; a zoomed-out board scales blocks visually by design
          .map((el) => ({ el, r: { width: el.offsetWidth, height: el.offsetHeight } }))
          .filter(({ r }) => r.width > 0 && (r.width < 24 || r.height < 24))
          .map(({ el, r }) => `${el.className || el.tagName} ${Math.round(r.width)}×${Math.round(r.height)}`)
      );
      expect(small).toEqual([]);
    });

    test("visual baseline: canvas + panel", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium" && !process.env.UPDATE_ALL, "baselines are per-browser; chromium is the reference");
      await openSynthesis(page, "en");
      await expect(page.locator(".av-synth-canvas-pane")).toHaveScreenshot(`canvas-${size.name}.png`);
    });
  });
}

test.describe("accessibility (axe, WCAG 2.1 A/AA)", () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  for (const lang of LANGS) {
    test(`[${lang}] no serious or critical violations in the synthesis pane`, async ({ page }) => {
      await openSynthesis(page, lang);
      const res = await new AxeBuilder({ page }).include(".av-synth-shell").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const bad = res.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
});

test.describe("real input", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("mouse: drag from inventory to canvas, then drag blocks together to bond", async ({ page }) => {
    await openSynthesis(page, "en", []);
    const vp = (await page.locator("[data-synth-viewport]").boundingBox())!;
    await page.dragAndDrop('[data-inv-tile-id="ci_01"]', "[data-synth-viewport]", { targetPosition: { x: 200, y: 160 } });
    await expect(page.locator(".av-tile")).toHaveCount(1);
    await page.dragAndDrop('[data-inv-tile-id="ct_01"]', "[data-synth-viewport]", { targetPosition: { x: 700, y: 160 } });
    await expect(page.locator(".av-tile")).toHaveCount(2);

    // drag Phassa so its left border meets Mahākusala's right border
    const [citta, ceta] = [page.locator('.av-tile[data-tile-id="ci_01"]'), page.locator('.av-tile[data-tile-id="ct_01"]')];
    const a = (await citta.boundingBox())!;
    const b = (await ceta.boundingBox())!;
    await page.mouse.move(b.x + 100, b.y + 70);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width + 100 + 8, a.y + 70 + 4, { steps: 12 });
    await page.mouse.up();
    await expect(page.locator(".av-synth-feedback")).toHaveClass(/is-valid/);
    await expect(page.locator(".av-tile-edge.is-bonded")).toHaveCount(2);
    expect(vp.width).toBeGreaterThan(800);
  });

  test("mouse: invalid pairing is repelled with a rejected flash", async ({ page }) => {
    await openSynthesis(page, "en", []);
    await page.dragAndDrop('[data-inv-tile-id="ci_01"]', "[data-synth-viewport]", { targetPosition: { x: 200, y: 160 } });
    await page.dragAndDrop('[data-inv-tile-id="rp_01"]', "[data-synth-viewport]", { targetPosition: { x: 700, y: 160 } });
    const a = (await page.locator('.av-tile[data-tile-id="ci_01"]').boundingBox())!;
    const b = (await page.locator('.av-tile[data-tile-id="rp_01"]').boundingBox())!;
    await page.mouse.move(b.x + 100, b.y + 70);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width + 100 + 6, a.y + 70, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator(".av-synth-feedback")).toHaveClass(/is-invalid/);
    await expect(page.locator(".av-tile-edge.is-rejected").first()).toBeVisible();
  });

  test("mouse: background drag pans, zoom buttons clamp, centre view resets", async ({ page }) => {
    await openSynthesis(page, "en");
    const board = page.locator("[data-synth-board]");
    const before = await board.getAttribute("style");
    const vp = (await page.locator("[data-synth-viewport]").boundingBox())!;
    await page.mouse.move(vp.x + vp.width - 30, vp.y + vp.height - 30);
    await page.mouse.down();
    await page.mouse.move(vp.x + vp.width - 130, vp.y + vp.height - 90, { steps: 6 });
    await page.mouse.up();
    expect(await board.getAttribute("style")).not.toBe(before);
    for (let i = 0; i < 8; i++) await page.locator('[data-synth-action="zoom-out"]').click();
    await expect(page.locator(".av-synth-zoom-lbl")).toHaveText("65%");
    await page.locator('[data-synth-action="reset-view"]').click();
    await expect(page.locator(".av-synth-zoom-lbl")).toHaveText("100%");
    await expect(board).toHaveAttribute("style", /translate\(24px, 24px\) scale\(1\)/);
  });

  test("keyboard only: select, move with arrows, Enter shows borders, Delete removes", async ({ page }) => {
    await openSynthesis(page, "en", ["ci_01", "ct_01"]);
    const ceta = page.locator('.av-tile[data-tile-id="ct_01"]');
    await ceta.focus();
    const x0 = (await ceta.boundingBox())!.x;
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('.av-tile[data-tile-id="ct_01"]')).toBeFocused();
    expect((await page.locator('.av-tile[data-tile-id="ct_01"]').boundingBox())!.x).toBeGreaterThan(x0);
    await page.locator('.av-tile[data-tile-id="ci_01"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-synth-edge-panel]")).toContainText("CK-MK1");
    await page.keyboard.press("Delete");
    await expect(page.locator(".av-tile")).toHaveCount(1);
  });

  test("keyboard only: bond two blocks without a pointer", async ({ page }) => {
    await openSynthesis(page, "en", ["ci_01", "ct_01"]);
    // spawn slots are 268px apart horizontally; Cetasika is right of Citta → Shift+Left lands it 220px away
    await page.locator('.av-tile[data-tile-id="ct_01"]').focus();
    await page.keyboard.press("ArrowLeft"); // 24px closer: 244 → within snap radius of 220
    await expect(page.locator(".av-synth-feedback")).toHaveClass(/is-valid/);
  });

  test("board persists across reload", async ({ page }) => {
    await openSynthesis(page, "en", ["nb_01", "ct_01"]);
    await page.waitForTimeout(400);
    await page.reload();
    await page.waitForSelector(".av-synth-shell");
    await expect(page.locator(".av-tile")).toHaveCount(2);
  });
});

test.describe("touch", () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  test("page can still be scrolled by swiping over the empty canvas", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "uses CDP");
    await openSynthesis(page, "en", []);
    const readScroll = () => page.evaluate(() => document.getElementById("reader-avatara")!.scrollTop);
    const cdp = await page.context().newCDPSession(page);
    const drag = async (x: number, y: number, dx: number, dy: number) => {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(400);
    };
    await expect(page.locator("[data-synth-viewport]")).toHaveCSS("touch-action", "pan-y");
    await page.locator("[data-synth-viewport]").scrollIntoViewIfNeeded();
    const box = (await page.locator("[data-synth-viewport]").boundingBox())!;
    const cx = Math.round(box.x + box.width / 2);
    const cy = Math.round(box.y + box.height / 2);

    const before = await readScroll();
    await drag(cx, cy, 0, -120); // swipe up over empty canvas → page scrolls down
    expect(await readScroll()).toBeGreaterThan(before);

    // a horizontal drag on empty canvas still pans the board
    const board = page.locator("[data-synth-board]");
    const t0 = await board.getAttribute("style");
    await page.locator("[data-synth-viewport]").scrollIntoViewIfNeeded();
    const box2 = (await page.locator("[data-synth-viewport]").boundingBox())!;
    await drag(Math.round(box2.x + box2.width / 2), Math.round(box2.y + box2.height / 2), -60, 0);
    expect(await board.getAttribute("style")).not.toBe(t0);
  });
});

// ── Challenge mode ───────────────────────────────────────────────────────────

async function openChallenge(page: Page, lang: Lang): Promise<void> {
  await openSynthesis(page, lang, []);
  await page.locator('[data-synth-mode="challenge"]').click();
  await page.waitForSelector(".av-ch");
}

for (const size of SIZES) {
  test.describe(`challenge mode ${size.name}`, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      hasTouch: size.touch,
      isMobile: size.touch && size.width < 800,
    });
    for (const lang of LANGS) {
      test(`[${lang}] both challenge kinds fit, answer and explain`, async ({ page }) => {
        await openChallenge(page, lang);
        const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

        // concomitance: options readable, answerable, results explained
        expect(await noOverflow()).toBeLessThanOrEqual(0);
        const opts = page.locator("[data-ch-opt]");
        expect(await opts.count()).toBeGreaterThanOrEqual(4);
        await opts.first().check();
        await page.locator("[data-ch-check]").click();
        await expect(page.locator(".av-ch-why").first()).toBeVisible();
        await expect(page.locator('.av-synth-feedback[role="status"]')).toBeVisible();
        expect(await noOverflow()).toBeLessThanOrEqual(0);
        await page.locator("[data-ch-next]").click();

        // pair: both borders shown with their Pāli labels, verdict explained
        await page.locator('[data-ch-kind="pair"]').click();
        await expect(page.locator(".av-ch-edge")).toHaveCount(2);
        const cards = await page.locator(".av-ch-card").evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth));
        expect(Math.max(...cards)).toBeLessThanOrEqual(0);
        await page.locator('[data-ch-answer="yes"]').click();
        await expect(page.locator("[data-ch-verdict]")).toBeVisible();
        expect(await noOverflow()).toBeLessThanOrEqual(0);

        // quick classification: 4 category buttons, hint, full path, feedback
        await page.locator("[data-ch-next]").click();
        await page.locator('[data-ch-kind="classify"]').click();
        await expect(page.locator("[data-ch-cat]")).toHaveCount(4);
        await page.locator("[data-ch-hint]").click();
        await expect(page.locator("[data-ch-hint-text]")).toBeVisible();
        await page.locator("[data-ch-cat]").first().click();
        if (await page.locator("[data-ch-div]").count()) await page.locator("[data-ch-div]").first().click();
        await expect(page.locator("[data-ch-verdict]")).toBeVisible();
        expect(await noOverflow()).toBeLessThanOrEqual(0);
        const clipped = await page.locator(".av-ch-card, .av-ch-actions .av-btn").evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth));
        expect(Math.max(...clipped)).toBeLessThanOrEqual(0);
      });
    }
  });
}

test.describe("challenge mode accessibility + keyboard", () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  for (const lang of LANGS) {
    test(`[${lang}] axe: no serious or critical violations (question and answered state)`, async ({ page }) => {
      await openChallenge(page, lang);
      const scan = () =>
        new AxeBuilder({ page }).include(".av-synth-shell").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      let bad = (await scan()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      await page.locator("[data-ch-check]").click();
      bad = (await scan()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test("keyboard only: tick with Space, check with Enter, next", async ({ page }) => {
    await openChallenge(page, "en");
    await page.locator("[data-ch-opt]").first().focus();
    await page.keyboard.press("Space");
    await expect(page.locator("[data-ch-opt]").first()).toBeChecked();
    await page.locator("[data-ch-check]").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-ch-next]")).toBeVisible();
  });

  test("switching modes keeps the canvas blocks", async ({ page }) => {
    await openSynthesis(page, "en", ["ct_01"]);
    await page.locator('[data-synth-mode="challenge"]').click();
    await page.locator('[data-synth-mode="canvas"]').click();
    await expect(page.locator(".av-tile")).toHaveCount(1);
  });
});

test.describe("challenge mode — classify + persisted scoreboard", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("the scoreboard survives a page reload", async ({ page }) => {
    await openChallenge(page, "en");
    await page.locator('[data-ch-kind="pair"]').click();
    await page.locator('[data-ch-answer="yes"]').click();
    await expect(page.locator("[data-ch-verdict]")).toBeVisible();
    const before = await page.locator(".av-synth-stats").innerText();
    expect(before).toMatch(/1/);
    await page.waitForTimeout(600); // let the debounced store flush
    await page.reload();
    await page.waitForSelector("[data-synth-mode]");
    await page.locator('[data-synth-mode="challenge"]').click();
    await page.waitForSelector(".av-ch");
    expect(await page.locator(".av-synth-stats").innerText()).toBe(before);
  });

  for (const lang of LANGS) {
    test(`[${lang}] classify axe: no serious or critical violations`, async ({ page }) => {
      await openChallenge(page, lang);
      await page.locator('[data-ch-kind="classify"]').click();
      const scan = () =>
        new AxeBuilder({ page }).include(".av-synth-shell").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      let bad = (await scan()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
      await page.locator("[data-ch-cat]").first().click();
      bad = (await scan()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test("keyboard only: Tab to a category, Enter to answer, next", async ({ page }) => {
    await openChallenge(page, "en");
    await page.locator('[data-ch-kind="classify"]').click();
    await page.locator("[data-ch-cat]").first().focus();
    await page.keyboard.press("Enter");
    if (await page.locator("[data-ch-div]").count()) {
      await page.locator("[data-ch-div]").first().focus();
      await page.keyboard.press("Enter");
    }
    await expect(page.locator("[data-ch-next]")).toBeVisible();
  });
});
