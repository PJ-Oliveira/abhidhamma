/** Prepares a real browser page for the tests that were written for Node and jsdom. */
import { vi } from 'vitest';

declare const __PROJECT_ROOT__: string;

const scope = globalThis as any;
scope.global = scope;
scope.process ??= {};
scope.process.cwd = () => __PROJECT_ROOT__;
scope.process.env ??= {};
for (const method of ['on', 'off', 'removeAllListeners']) scope.process[method] ??= () => scope.process;
scope.process.listeners ??= () => [];

// The tests decide which storage exists, and replace it with stand-ins by plain assignment. So, as in jsdom, a page
// starts without the asynchronous ones; the end-to-end suites are where the real ones are tested.
function replaceable(owner: object, values: Record<string, unknown>) {
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(owner, name, { value, writable: true, configurable: true });
  }
}
delete (Window.prototype as any).caches;
replaceable(window, { indexedDB: undefined, localStorage, sessionStorage, visualViewport: undefined, crypto });
delete scope.caches;
// Features that jsdom does not have. The tests cover both sides: without them, and with a stand-in that they install.
for (const name of ['gpu', 'serviceWorker', 'storage', 'clipboard']) delete (Navigator.prototype as any)[name];
delete (Document.prototype as any).caretRangeFromPoint;
delete (Document.prototype as any).caretPositionFromPoint;
delete (Range.prototype as any).getBoundingClientRect;
delete (HTMLElement.prototype as any).focusGroup;
delete scope.onbeforeinstallprompt;
delete (Window.prototype as any).onbeforeinstallprompt;
delete scope.IntersectionObserver;
localStorage.clear(); // all test files share one origin
sessionStorage.clear();

// See vitest.browser.config.ts. The full address keeps Vite from adding a query of its own to it.
let generation = 0;
scope.__fresh = (file: string) => `${location.origin}${file}${generation ? `?fresh=${generation}` : ''}`;
vi.resetModules = () => {
  generation += 1;
  return vi;
};

// Promises of the browser itself (Response.json, Blob.text…) settle in a task of their own, which a fake clock does
// not wait for.
const realTimeout = setTimeout.bind(window);
const settle = async () => {
  for (let turn = 0; turn < 3; turn += 1) await new Promise((done) => realTimeout(done, 0));
};
for (const name of ['advanceTimersByTimeAsync', 'runAllTimersAsync', 'runOnlyPendingTimersAsync'] as const) {
  const original = vi[name].bind(vi) as (ms: number) => Promise<unknown>;
  (vi as any)[name] = async (ms: number) => {
    await settle();
    await original(ms);
    await settle();
    return vi;
  };
}
