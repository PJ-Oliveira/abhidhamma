/** What the reader sees when a file cannot be loaded, storage is refused, or the network is gone, and how the app recovers. */
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { HTTPRequest, Page } from 'puppeteer';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getAvataraStrings } from '../../src/abhidhammavatara/i18n.js';
import { t } from '../../src/i18n.js';
import { APP_OFFLINE_CACHE_NAME } from '../../src/abhidhamma-srs/offline-store.js';
import { assertSiteServed, BASE_URL, launchBrowser, openSite, type LaunchedBrowser, type PageSession } from './helpers.js';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const AV = '#reader-avatara';
const av = getAvataraStrings('en');

let launched: LaunchedBrowser;
beforeAll(async () => {
  await assertSiteServed();
  launched = await launchBrowser();
});
afterAll(async () => {
  await launched?.close();
});

const press = (page: Page, selector: string): Promise<void> => page.$eval(selector, (e) => (e as HTMLElement).click());
const goTo = (page: Page, hash: string): Promise<void> => page.evaluate((h) => { location.hash = h; }, hash);
const typeInto = (page: Page, selector: string, text: string): Promise<void> =>
  page.$eval(selector, (e, v) => { (e as HTMLInputElement).value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, text);
const waitText = (page: Page, selector: string, text: string) =>
  page.waitForFunction((sel, txt) => document.querySelector(sel)?.textContent?.includes(txt), { timeout: 15_000 }, selector, text);

/** Refuses the requests whose address contains one of `parts`, until `heal()`. */
async function breakRequests(page: Page, ...parts: string[]): Promise<() => void> {
  let broken = true;
  await page.setRequestInterception(true);
  page.on('request', (r: HTTPRequest) => void (broken && parts.some((p) => r.url().includes(p)) ? r.abort('failed') : r.continue()));
  return () => { broken = false; };
}

/** Opens the site, breaks some files, and loads it again at `hash`. */
async function withBroken(parts: string[], hash: string, check: (s: PageSession, heal: () => void) => Promise<void>): Promise<void> {
  const s = await openSite(launched.browser);
  try {
    const heal = await breakRequests(s.page, ...parts);
    await s.page.goto('about:blank');
    await s.page.goto(BASE_URL + hash, { waitUntil: 'load' });
    await check(s, heal);
    expect(s.pageErrors).toEqual([]);
  } finally {
    await s.dispose();
  }
}

describe('a file cannot be loaded', () => {
  it('the list of texts: a message asks to check the connection', async () => {
    await withBroken(['data/manifest.json'], '#/tipitaka', async ({ page }) => {
      await waitText(page, '#content .message[role="status"]', t('loadFailed', 'en'));
    });
  });

  it('a text: the message replaces "Loading…", other texts still open, and so does this one afterwards', async () => {
    await withBroken(['data/works/dhammasangani/'], '#/tipitaka/dhammasangani/mula/0', async ({ page }, heal) => {
      await waitText(page, '#content .message', t('loadFailed', 'en'));
      await goTo(page, '#/tipitaka/dhatukatha/mula/0');
      await page.waitForSelector('#content .seg');
      heal();
      await goTo(page, '#/tipitaka/dhammasangani/mula/0');
      await page.waitForFunction(() => document.getElementById('breadcrumb')!.textContent!.includes('Dhammasaṅgaṇī') && document.querySelector('#content .seg'));
    });
  });

  it('the dossier: the message, and it opens once the file is back', async () => {
    await withBroken(['data/dossiers/'], '#/dossier/sukkhavipassaka', async ({ page }, heal) => {
      await waitText(page, '#content .message', t('loadFailed', 'en'));
      heal();
      await goTo(page, '#/tipitaka');
      await goTo(page, '#/dossier/sukkhavipassaka');
      await page.waitForSelector('.dossier-passage-card');
    });
  });

  it('the main dictionary: common words are still found', async () => {
    await withBroken(['pali_core.json'], '#/dictionary?q=ca', async ({ page }) => {
      await page.waitForSelector('#dict-results .dict-entry');
    });
  });

  it('both dictionaries: a message, and the next search tries again', async () => {
    await withBroken(['data/dictionary/'], '#/dictionary?q=kusala', async ({ page }, heal) => {
      await waitText(page, '#dict-results', t('loadFailed', 'en'));
      heal();
      await typeInto(page, '#dict-search', 'citta');
      await waitText(page, '#dict-results .dict-entry', 'citta');
    });
  });

  it('the search index: a message, and the next search tries again', async () => {
    await withBroken(['data/search/'], '#/search', async ({ page }, heal) => {
      await typeInto(page, '#search-input', 'kusala');
      await waitText(page, '#search-results', t('searchUnavailable', 'en'));
      heal();
      await typeInto(page, '#search-input', 'citta');
      await page.waitForFunction(() => document.querySelectorAll('#search-results [role="button"]').length === 50);
    });
  });

  it('the debate: the button says so, and the next click tries again', async () => {
    await withBroken(['js/ai-feature/ui.js'], '#/tipitaka', async ({ page }, heal) => {
      await page.waitForSelector('.node-label.leaf');
      await press(page, '#btn-toggle-interlocutor');
      await waitText(page, '#btn-toggle-interlocutor', t('debate_btn_error', 'en'));
      expect(await page.$eval('#interlocutor-container', (e) => (e as HTMLElement).style.display)).toBe('none');
      heal();
      await press(page, '#btn-toggle-interlocutor');
      await page.waitForSelector('#interlocutor-container select', { visible: true });
      expect(await page.$eval('#btn-toggle-interlocutor', (b) => [b.textContent, b.getAttribute('aria-expanded')])).toEqual([t('debate_btn_close', 'en'), 'true']);
    });
  });

  it('the Abhidhammāvatāra study data: "Try again" loads them', async () => {
    await withBroken(['abhidhammavatara_dataset.json'], '#/study-abhidhammavatara/study', async ({ page }, heal) => {
      await waitText(page, `${AV} .av-empty-card`, av.loadDatasetError);
      await press(page, `${AV} [data-action="retry-load"]`);
      await waitText(page, `${AV} .av-empty-card`, av.loadDatasetError);
      heal();
      await press(page, `${AV} [data-action="retry-load"]`);
      await page.waitForSelector(`${AV} [data-action="start-global-srs"]`);
    });
  });
});

describe('the browser refuses storage', () => {
  it.each([
    ['localStorage', () => {
      const refuse = (): never => { throw new DOMException('refused', 'SecurityError'); };
      Object.assign(Storage.prototype, { getItem: refuse, setItem: refuse, removeItem: refuse });
    }],
    ['a full localStorage', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }],
    ['IndexedDB', () => { Object.defineProperty(window, 'indexedDB', { value: undefined }); }],
    ['the file system and the cache', () => { Object.defineProperty(navigator, 'storage', { value: undefined }); delete (window as any).caches; }],
  ] as const)('%s: reading, the Lab and the Abhidhammāvatāra still work', async (_, refuse) => {
    const s = await openSite(launched.browser);
    const { page } = s;
    try {
      await page.evaluateOnNewDocument(refuse);
      await page.goto('about:blank');
      await page.goto(`${BASE_URL}#/tipitaka/dhatukatha/mula/0`, { waitUntil: 'load' });
      await page.waitForSelector('#content .seg');
      await press(page, '#content .bm-btn, #content [class*="bookmark"]');
      await goTo(page, '#/srs/mnemonic');
      await page.waitForSelector('#srs-mnemonic-main .mnem-title', { visible: true });
      await press(page, '#srs-mnemonic-main [data-bin-mode="challenge"]');
      await press(page, '#srs-mnemonic-main #mnem-bin-verify');
      await goTo(page, '#/study-abhidhammavatara/study');
      await page.waitForSelector(`${AV} [data-action="open-chapter"]`);
      await press(page, `${AV} [data-action="open-chapter"]`);
      await press(page, `${AV} [data-action="toggle-read"]`);
      await page.waitForSelector(`${AV} [data-action="toggle-read"].av-btn-success`);
      expect(s.pageErrors).toEqual([]);
    } finally {
      await s.dispose();
    }
  });
});

describe('Abhidhammāvatāra progress', () => {
  const READ = `${AV} [data-action="toggle-read"].av-btn-success`;
  const openFirstChapter = async (page: Page): Promise<void> => {
    await page.waitForSelector(`${AV} [data-action="open-chapter"]`);
    await press(page, `${AV} [data-action="open-chapter"]`);
    await page.waitForSelector(`${AV} [data-action="toggle-read"]`);
  };
  const readUnits = (page: Page): Promise<(string | undefined)[]> => page.$$eval(READ, (list) => list.map((b) => (b as HTMLElement).dataset.unitId));
  const markRead = async (page: Page, n: number): Promise<void> => {
    await page.$$eval(`${AV} [data-action="toggle-read"]`, (list, i) => (list[i] as HTMLElement).click(), n);
    await page.waitForFunction((sel, i) => document.querySelectorAll(sel)[i]!.classList.contains('av-btn-success'), {}, `${AV} [data-action="toggle-read"]`, n);
  };

  it('a backup is downloaded, then merged into or put in place of the progress of another browser; a wrong file changes nothing', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatara-backup-'));
    const file = (name: string, text: string): string => {
      fs.writeFileSync(path.join(dir, name), text);
      return path.join(dir, name);
    };
    const from = await openSite(launched.browser, { hash: '#/study-abhidhammavatara/study' });
    const to = await openSite(launched.browser, { hash: '#/study-abhidhammavatara/study' });
    try {
      await from.page.evaluate(() => {
        const original = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => { void (blob as Blob).text().then((text) => { (window as any).saved = text; }); return original(blob); };
      });
      await openFirstChapter(from.page);
      await markRead(from.page, 0);
      await press(from.page, `${AV} [data-action="export-json"]`);
      await waitText(from.page, AV, av.backupExported);
      const backup = await (await from.page.waitForFunction(() => (window as any).saved as string)).jsonValue() as string;

      await openFirstChapter(to.page);
      await markRead(to.page, 1);
      const restore = async (chosen: string, message: string, strategy?: string): Promise<void> => {
        if (strategy) await to.page.select(`${AV} [data-import-strategy]`, strategy);
        await (await to.page.$<HTMLInputElement>(`${AV} input[data-import-file]`))!.uploadFile(chosen);
        await waitText(to.page, AV, message);
      };
      for (const [name, text] of [['text.json', 'not JSON'], ['other.json', '{"schemaVersion":1,"module":"other"}'], ['list.json', 'null']] as const) {
        await restore(file(name, text), av.backupInvalid);
        expect(await readUnits(to.page)).toHaveLength(1);
        await press(to.page, `${AV} [data-av-tab="study"]`); // clears the message
      }
      const good = file('backup.json', backup);
      await restore(good, av.backupImported);
      expect(await readUnits(to.page)).toHaveLength(2);
      await press(to.page, `${AV} [data-av-tab="study"]`); // clears the message, so the next one is waited for
      await to.page.waitForFunction((sel, m) => !document.querySelector(sel)!.textContent!.includes(m), {}, AV, av.backupImported);
      await restore(good, av.backupImported, 'replace');
      expect(await readUnits(to.page)).toEqual(await readUnits(from.page));
      await to.page.reload();
      await openFirstChapter(to.page);
      expect(await readUnits(to.page)).toHaveLength(1);
      expect([...from.pageErrors, ...to.pageErrors, ...to.consoleErrors]).toEqual([]);
    } finally {
      await from.dispose();
      await to.dispose();
      fs.rmSync(dir, { recursive: true });
    }
  });

  it('a unit marked as read in one tab shows as read in another', async () => {
    const s = await openSite(launched.browser, { hash: '#/study-abhidhammavatara/study' });
    try {
      const other = await s.page.browserContext().newPage();
      await other.goto(`${BASE_URL}#/study-abhidhammavatara/study`);
      await openFirstChapter(other);
      await openFirstChapter(s.page);
      await markRead(s.page, 0);
      await other.waitForSelector(READ);
      expect(await readUnits(other)).toEqual(await readUnits(s.page));
    } finally {
      await s.dispose();
    }
  });
});

describe('without a network', () => {
  const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

  it('after one visit, every text, tool and study tab opens with the server gone', { timeout: 120_000 }, async () => {
    const server = http.createServer((req, res) => {
      const name = decodeURIComponent(new URL(req.url!, 'http://x').pathname).replace(/\/$/, '/index.html');
      fs.readFile(path.join(REPO, name), (err, data) => {
        res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(name)] ?? 'application/octet-stream' });
        res.end(err ? '' : data);
      });
    });
    await new Promise<void>((done) => server.listen(0, 'localhost', done));
    const site = `http://localhost:${(server.address() as AddressInfo).port}/`;
    const context = await launched.browser.createBrowserContext();
    try {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(site);
      await page.waitForSelector('.node-label.leaf');
      const search = async (word: string): Promise<void> => {
        await goTo(page, '#/search');
        await typeInto(page, '#search-input', word);
      };
      const stored = await page.evaluate(async (cacheName) => {
        const { active } = await navigator.serviceWorker.ready;
        active!.postMessage({ type: 'precache-corpus' }); // what the app itself sends after ten seconds
        const cache = await caches.open(cacheName);
        let count = 0;
        for (let same = 0; same < 8 || count < 200;) {
          await new Promise((r) => setTimeout(r, 250));
          const now = (await cache.keys()).length;
          same = now === count ? same + 1 : 0;
          count = now;
        }
        return count;
      }, APP_OFFLINE_CACHE_NAME);
      expect(stored).toBeGreaterThan(250);

      await search('kusala');
      await page.waitForFunction(() => document.querySelectorAll('#search-results [role="button"]').length === 50);
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      await page.goto('about:blank');
      await page.goto(`${site}#/tipitaka/patthana/mula/17`);
      await page.waitForSelector('#content .seg');
      await goTo(page, '#/dictionary?q=kusala');
      await page.waitForSelector('#dict-results .dict-entry');
      // The search index is large: only the parts already used are kept, unless the reader asks for the full copy.
      await search('kusala');
      await page.waitForFunction(() => document.querySelectorAll('#search-results [role="button"]').length === 50);
      await search('viññāṇa');
      await waitText(page, '#search-results', t('searchUnavailable', 'en'));
      await goTo(page, '#/dossier/sukkhavipassaka');
      await page.waitForSelector('.dossier-passage-card');
      await goTo(page, '#/srs/mnemonic');
      await page.waitForSelector('#srs-mnemonic-main .mnem-title', { visible: true });
      for (const tab of ['study', 'game', 'quest', 'synthesis', 'anki']) {
        await goTo(page, `#/study-abhidhammavatara/${tab}`);
        await page.waitForSelector(`${AV} .av-body-mount > *`);
      }
      expect(errors).toEqual([]);
    } finally {
      await context.close();
      server.close();
    }
  });
});
