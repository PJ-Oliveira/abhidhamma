import { describe, it, expect, vi, afterEach } from 'vitest';

// Isolate the catalog: it has no label for part keys (empty string), the case the
// `|| part.label` fallback in renderPartTabs is written for.
vi.mock('../../src/i18n.js', async (orig) => {
  const real = await orig<typeof import('../../src/i18n.js')>();
  return { ...real, t: (key: string, lang: any) => (key.startsWith('part_') ? '' : real.t(key, lang)) };
});

import { bootApp, disposeBoot, $$ } from './cov-shell-helpers.js';

afterEach(() => {
  disposeBoot();
  history.replaceState(null, '', '/');
});

describe('app.ts part tab label fallback', () => {
  it('uses the manifest part label when the catalog has no label for the part key', async () => {
    await bootApp({
      hash: '#/tipitaka/dhammasangani/mula/0',
      waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0),
    });
    expect($$('#part-tabs .part-tab').map((b) => b.textContent)).toEqual(['Mūla', 'Aṭṭhakathā']);
  });
});
