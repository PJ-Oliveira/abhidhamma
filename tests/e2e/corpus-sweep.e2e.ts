/** Opens every page of every text in each language and compares what is on screen with the data file. */
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Manifest, Segment } from '../../src/types.js';
import { assertSiteServed, launchBrowser, openSite, type LaunchedBrowser } from './helpers.js';

const DATA = fileURLToPath(new URL('../../data/', import.meta.url));
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(DATA + file, 'utf8')) as T;
const PAGES = Object.values(read<Manifest>('manifest.json').groups).flat().flatMap((work) =>
  Object.entries(work.parts).flatMap(([part, { files }]) => files.map((file, chunk) => ({ hash: `#/tipitaka/${work.id}/${part}/${chunk}`, file: `works/${work.id}/${file}` }))),
);

describe('every page of every text', () => {
  let launched: LaunchedBrowser;
  beforeAll(async () => {
    await assertSiteServed();
    launched = await launchBrowser();
  });
  afterAll(async () => {
    await launched?.close();
  });

  it.concurrent.each(['en', 'pt', 'es'] as const)('%s', { timeout: 300_000 }, async (lang) => {
    const s = await openSite(launched.browser);
    try {
      await s.page.evaluate((l) => localStorage.setItem('atp.settings.v1', JSON.stringify({ uiLang: l, translationLang: l })), lang);
      await s.page.reload({ waitUntil: 'load' });
      await s.page.waitForSelector('.node-label.leaf');
      const problems: string[] = [];
      for (const { hash, file } of PAGES) {
        const ids = read<Segment[]>(file).map((seg) => String(seg.id));
        const found = await s.page.evaluate(async (target) => {
          const content = document.getElementById('content')!;
          content.textContent = '';
          location.hash = target;
          for (let i = 0; i < 1500 && !content.querySelector('.seg, .message:not(:empty)'); i++) await new Promise((r) => setTimeout(r, 10));
          const text = content.innerText;
          return {
            ids: [...content.querySelectorAll<HTMLElement>('.seg')].map((e) => e.dataset.segId),
            // Marks of a rendering fault: missing values, markup shown as text, characters lost in a conversion.
            faults: text.match(/.{0,20}(^undefined$|\[object |\bNaN\b|<\/?[a-z]+>|&(?:amp|lt|gt|quot|#\d+);|\uFFFD).{0,20}/gm) ?? [],
          };
        }, hash);
        if (JSON.stringify(found.ids) !== JSON.stringify(ids)) problems.push(`${hash}: ${found.ids.length} of ${ids.length} segments`);
        problems.push(...found.faults.map((f) => `${hash}: ${f}`));
      }
      expect(problems).toEqual([]);
      expect([s.pageErrors, s.consoleErrors, s.httpErrors]).toEqual([[], [], []]);
    } finally {
      await s.dispose();
    }
  });
});
