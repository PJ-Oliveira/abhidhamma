import { describe, it, expect, vi } from 'vitest';

// Isolate the catalog: simulate a catalog that has no label for the part key (empty string),
// which is the situation the `|| part.label` fallback in tree.ts is written for.
vi.mock('../../src/i18n.js', async (orig) => {
  const real = await orig<typeof import('../../src/i18n.js')>();
  return { ...real, t: (key: string, lang: any) => (key.startsWith('part_') ? '' : real.t(key, lang)) };
});

import { renderTree } from '../../src/tree.js';
import { MANIFEST } from './cov-shell-helpers.js';

describe('tree.ts part label fallback', () => {
  it('falls back to the manifest part.label when the catalog yields an empty label', () => {
    const c = document.createElement('div');
    renderTree(MANIFEST as any, c, vi.fn());
    const leaves = Array.from(
      c.querySelectorAll<HTMLElement>('.node-label.leaf[data-work-id="dhammasangani"]')
    );
    expect(leaves.map((l) => l.textContent)).toEqual(['Mūla', 'Aṭṭhakathā']);
  });
});
