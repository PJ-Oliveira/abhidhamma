/** True when the tests run inside a real browser (vitest.browser.config.ts) instead of jsdom. */
export const IN_BROWSER = '__vitest_browser__' in globalThis;
