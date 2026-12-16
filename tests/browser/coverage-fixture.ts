import { test as base, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Drop-in replacement for Playwright's `test` that, when E2E_COVERAGE_DIR is set, records the V8 coverage of the
 * site's own scripts (js/**) for every test and writes it in the same format as tests/e2e/helpers.ts, so
 * scripts/e2e_coverage.mjs can merge both suites. Without the variable it does nothing.
 *
 * Playwright returns raw V8 function coverage (nested ranges with counts). It is flattened here into the list of
 * executed [start, end) ranges: outer ranges are applied first and inner ones override them, which is how V8
 * nests block counts.
 */
export const test = base.extend<{ jsCoverage: void }>({
  jsCoverage: [
    async ({ page, browserName }, use) => {
      const dir = process.env.E2E_COVERAGE_DIR;
      const enabled = Boolean(dir) && browserName === "chromium";
      if (enabled) await page.coverage.startJSCoverage({ resetOnNavigation: false });
      await use();
      if (!enabled) return;
      try {
        const entries = await page.coverage.stopJSCoverage();
        const own = entries.filter((e) => /\/js\/.+\.js(\?|$)/.test(e.url) && typeof e.source === "string");
        const out = own.map((e) => ({ url: e.url, text: e.source!, ranges: executedRanges(e.source!.length, e.functions) }));
        fs.mkdirSync(dir!, { recursive: true });
        const name = `pw-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
        fs.writeFileSync(path.join(dir!, name), JSON.stringify(out));
      } catch {
        /* coverage is best effort: it must never fail a test */
      }
    },
    { auto: true },
  ],
});

export { expect };

type V8Function = { ranges: { startOffset: number; endOffset: number; count: number }[] };

function executedRanges(length: number, functions: V8Function[]): { start: number; end: number }[] {
  const hit = new Uint8Array(length);
  const ranges = functions.flatMap((f) => f.ranges).sort((a, b) => b.endOffset - b.startOffset - (a.endOffset - a.startOffset));
  for (const r of ranges) hit.fill(r.count > 0 ? 1 : 0, r.startOffset, Math.min(r.endOffset, length));
  const out: { start: number; end: number }[] = [];
  for (let i = 0; i < length; ) {
    if (!hit[i]) {
      i++;
      continue;
    }
    const start = i;
    while (i < length && hit[i]) i++;
    out.push({ start, end: i });
  }
  return out;
}
