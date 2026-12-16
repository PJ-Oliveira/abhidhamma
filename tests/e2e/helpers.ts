import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import puppeteer, { type Browser, type ElementHandle, type Page } from 'puppeteer';

/**
 * Shared harness for the E2E suite.
 *
 * - The site must already be served (default http://localhost:8765/, e.g.
 *   `python3 -m http.server 8765` from the repo root). If it is not reachable the
 *   suite FAILS: there is no silent skip.
 * - Chrome is spawned by us (headless=new + remote debugging port) and puppeteer
 *   attaches to it. Each browser gets a throw-away profile directory.
 * - Each page gets an isolated browser context (fresh localStorage/IndexedDB/caches).
 */

export const BASE_URL: string = (process.env.E2E_BASE_URL ?? 'http://localhost:8765/').replace(/\/?$/, '/');

export const CHROME_PATH: string =
  process.env.E2E_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export interface Viewport {
  width: number;
  height: number;
  mobile?: boolean;
  deviceScaleFactor?: number;
}

export const DESKTOP: Viewport = { width: 1280, height: 800 };
export const PHONE: Viewport = { width: 375, height: 812, mobile: true, deviceScaleFactor: 2 };
export const TABLET: Viewport = { width: 820, height: 1180, mobile: true, deviceScaleFactor: 2 };

/** Throws unless the site answers with its corpus manifest. Never skips. */
export async function assertSiteServed(): Promise<void> {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome não encontrado em ${CHROME_PATH} (defina E2E_CHROME).`);
  }
  let res: Response;
  try {
    res = await fetch(new URL('data/manifest.json', BASE_URL));
  } catch (err) {
    throw new Error(`Site não está no ar em ${BASE_URL}: ${(err as Error).message}`);
  }
  if (!res.ok) throw new Error(`GET ${BASE_URL}data/manifest.json → HTTP ${res.status}`);
}

export interface LaunchedBrowser {
  browser: Browser;
  close: () => Promise<void>;
}

export async function launchBrowser(): Promise<LaunchedBrowser> {
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'abhi-e2e-'));
  const chrome: ChildProcess = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      // Chrome refuses to start as root (containers, CI) unless the sandbox is disabled.
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/json/version`);
      up = true;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  if (!up) {
    chrome.kill('SIGKILL');
    throw new Error('Chrome não abriu a porta de depuração.');
  }
  const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, protocolTimeout: 60000 });
  return {
    browser,
    close: async () => {
      try {
        await browser.close();
      } catch {
        /* already gone */
      }
      if (chrome.exitCode === null && chrome.signalCode === null) {
        await new Promise<void>((resolve) => {
          chrome.once("exit", () => resolve());
          chrome.kill("SIGKILL");
        });
      }
      // Best-effort cleanup: Chrome helper processes can still write into the profile for a moment after
      // the main process exits. A leftover temp dir must never fail a test run.
      try {
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
      } catch {
        /* leftover profile in os.tmpdir(); ignored */
      }
    },
  };
}

export interface PageSession {
  page: Page;
  /** Uncaught exceptions thrown in the page. */
  pageErrors: string[];
  /** console.error calls. */
  consoleErrors: string[];
  /** Failed network requests / HTTP >= 400 responses for same-origin resources. */
  httpErrors: string[];
  /** Closes the isolated context and returns the page to the caller's disposal. */
  dispose: () => Promise<void>;
}

/**
 * Opens the site in a fresh, isolated browser context.
 * Error collectors are attached BEFORE navigation so nothing is missed.
 */
export async function openSite(
  browser: Browser,
  opts: { viewport?: Viewport; hash?: string; waitForTree?: boolean } = {},
): Promise<PageSession> {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setBypassServiceWorker(true);
  const viewport = opts.viewport ?? DESKTOP;
  await page.setViewport({
    width: viewport.width,
    height: viewport.height,
    isMobile: Boolean(viewport.mobile),
    hasTouch: Boolean(viewport.mobile),
    deviceScaleFactor: viewport.deviceScaleFactor ?? 1,
  });

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const httpErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message)));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.url().startsWith(BASE_URL) && r.status() >= 400) httpErrors.push(`${r.status()} ${r.url()}`);
  });
  page.on('requestfailed', (r) => {
    if (r.url().startsWith(BASE_URL)) httpErrors.push(`failed ${r.url()} ${r.failure()?.errorText ?? ''}`);
  });

  // Optional browser-side JS coverage (see scripts/e2e_coverage.mjs): enabled by E2E_COVERAGE_DIR.
  const coverageDir = process.env.E2E_COVERAGE_DIR;
  if (coverageDir) await page.coverage.startJSCoverage({ resetOnNavigation: false });

  await page.goto(BASE_URL + (opts.hash ?? ''), { waitUntil: 'load' });
  if (opts.waitForTree !== false) {
    await page.waitForSelector('.node-label.leaf', { timeout: 30000 });
  }
  return {
    page,
    pageErrors,
    consoleErrors,
    httpErrors,
    dispose: async () => {
      if (coverageDir) await saveCoverage(page, coverageDir);
      await context.close();
    },
  };
}

/** Writes the page's V8 coverage as one JSON file (only scripts served by the site under test). */
async function saveCoverage(page: Page, dir: string): Promise<void> {
  try {
    const entries = await page.coverage.stopJSCoverage();
    const own = entries.filter((e) => e.url.startsWith(BASE_URL) && /\/js\//.test(e.url));
    fs.mkdirSync(dir, { recursive: true });
    const name = `cov-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
    fs.writeFileSync(path.join(dir, name), JSON.stringify(own.map((e) => ({ url: e.url, text: e.text, ranges: e.ranges }))));
  } catch {
    /* coverage is best effort: a closed page must never fail a test */
  }
}

/**
 * Expands every collapsed ancestor list of a tree node (group → author → emphasis → work) so that the node
 * becomes visible and clickable. The Tipiṭaka tree nests Contemporary Commentaries as
 * Author → Emphasis → Work, and each level starts collapsed.
 */
export async function expandTreeAncestors(page: Page, node: ElementHandle<Element>): Promise<void> {
  await page.evaluate((el) => {
    const closed: HTMLElement[] = [];
    for (let up = el.parentElement; up && up.id !== 'tree'; up = up.parentElement) {
      if (up.tagName === 'UL' && (up as HTMLElement).style.display === 'none') closed.unshift(up as HTMLElement);
    }
    // Outermost first: each label toggles the list that follows it.
    for (const ul of closed) (ul.previousElementSibling as HTMLElement | null)?.click();
  }, node);
}

/** Plain delay for UI transitions that have no observable event. Keep it short. */
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
