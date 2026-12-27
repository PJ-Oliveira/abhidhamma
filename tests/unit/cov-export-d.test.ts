import { describe, it, expect, vi, afterEach } from 'vitest';
import { IN_BROWSER } from '../setup/environment.js';

/**
 * The i18n dictionary always returns the key itself for unknown entries, so the last-resort fallbacks in
 * export.ts (group key, part label, part key) are only reachable when the translation function yields an
 * empty string. The i18n module is an external dependency of export.ts, so it is replaced here.
 * Replacing a module again after vi.resetModules() only works in Node, so these run with jsdom only.
 */
async function withBlankI18n(blankPrefixes: string[]) {
  vi.resetModules();
  vi.doMock('../../src/i18n.js', async (orig) => {
    const actual = await orig<typeof import('../../src/i18n.js')>();
    return {
      ...actual,
      t: (key: string, lang: any) => (blankPrefixes.some((p) => key.startsWith(p)) ? '' : actual.t(key, lang)),
    };
  });
  return import('../../src/export.js');
}

afterEach(() => {
  vi.doUnmock('../../src/i18n.js');
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('title fallbacks when no translation exists', () => {
  it.skipIf(IN_BROWSER)('group title: static table, then i18n, then the raw group key', async () => {
    const exp = await withBlankI18n(['groupTitle_']);
    expect(exp.getGroupDisplayTitle('abhidhamma', 'en')).toBe('Abhidhamma Piṭaka (Canonical Texts, Commentaries & Subcommentaries)');
    expect(exp.getGroupDisplayTitle('brand_new_group', 'en')).toBe('brand_new_group');
    expect(exp.getGroupDisplayTitle('brand_new_group', 'pt')).toBe('brand_new_group');
  });

  it('group title uses i18n when only the static table lacks the group', async () => {
    const { getGroupDisplayTitle } = await import('../../src/export.js');
    expect(getGroupDisplayTitle('brand_new_group', 'en')).toBe('groupTitle_brand_new_group');
  });

  it.skipIf(IN_BROWSER)('part title: static table, then i18n, then the manifest label, then the part key', async () => {
    const exp = await withBlankI18n(['part_']);
    expect(exp.getPartDisplayTitle('mula', 'Ignored label', 'en')).toBe('Mūla (Root Text)');
    expect(exp.getPartDisplayTitle('custom', 'Manifest Label', 'en')).toBe('Manifest Label');
    expect(exp.getPartDisplayTitle('custom', '', 'en')).toBe('custom');
    expect(exp.getPartDisplayTitle('custom', undefined, 'es')).toBe('custom');
  });

  it.skipIf(IN_BROWSER)('export panel: a part checkbox without translation is labelled with its key', async () => {
    document.body.innerHTML = '<div id="c"></div>';
    const exp = await withBlankI18n(['part_']);
    const container = document.getElementById('c')!;
    exp.initExportPanel(
      { groups: { abhidhamma: [{ id: 'w', title: 'W', parts: { mula: { label: 'L', count: 0, files: [], toc: [] }, zeta: { label: 'Z', count: 0, files: [], toc: [] } } }] } },
      container,
      () => 'w'
    );
    const labels = Array.from(container.querySelectorAll('#export-parts label')).map((l) => l.textContent);
    expect(labels).toEqual(['mula', 'zeta']);
  });
});
