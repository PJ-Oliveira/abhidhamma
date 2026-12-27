import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderTree, markActiveLeaf, markActiveDossierLeaf } from '../../src/tree.js';
import { settings } from '../../src/state.js';
import { DOSSIERS } from '../../src/dossier.js';
import { t } from '../../src/i18n.js';
import { MANIFEST } from './cov-shell-helpers.js';

const manifest = MANIFEST as any;

describe('tree.ts', () => {
  let container: HTMLElement;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    settings.uiLang = 'en';
  });

  it('renders groups in fixed order abhidhamma, outros, visuddhimagga, comentarios with localized titles', () => {
    renderTree(manifest, container, vi.fn());
    const titles = Array.from(container.querySelectorAll('.group-title')).map((e) => e.textContent);
    expect(titles).toEqual([
      t('groupTitle_abhidhamma', 'en'),
      t('groupTitle_outros', 'en'),
      t('groupTitle_visuddhimagga', 'en'),
      t('groupTitle_comentarios', 'en'),
    ]);
    expect(titles[3]).toBe('Contemporary Commentaries');
  });

  it('localizes group titles/leaf labels with settings.uiLang (pt)', () => {
    settings.uiLang = 'pt';
    renderTree(manifest, container, vi.fn());
    expect(container.querySelector('.group-title')!.textContent).toBe('Abhidhamma Piṭaka');
    expect(container.querySelectorAll('.group-title')[3]!.textContent).toBe('Comentários Contemporâneos');
    const leaf = container.querySelector('.node-label.leaf[data-work-id="the-buddhas-path"]')!;
    expect(leaf.textContent).toBe('Texto');
    settings.uiLang = 'en';
    renderTree(manifest, container, vi.fn());
    expect(container.querySelector('.node-label.leaf[data-work-id="the-buddhas-path"]')!.textContent).toBe('Text');
  });

  it('skips groups that are missing or empty and clears previous content', () => {
    container.innerHTML = '<p id="old">old</p>';
    renderTree({ groups: { abhidhamma: [], comentarios: [(manifest.groups.comentarios as any)[0]] } } as any, container, vi.fn());
    expect(container.querySelector('#old')).toBeNull();
    const titles = Array.from(container.querySelectorAll('.group-title')).map((e) => e.textContent);
    expect(titles).toEqual(['Contemporary Commentaries']);
  });

  it('no dossier group when onSelectDossier is omitted; with it, one leaf per DOSSIER with data-dossier-id', () => {
    renderTree(manifest, container, vi.fn());
    expect(container.querySelector('.dossier-leaf')).toBeNull();
    expect(container.querySelectorAll('.group-title')).toHaveLength(4);

    const onDossier = vi.fn();
    renderTree(manifest, container, vi.fn(), onDossier);
    const titles = Array.from(container.querySelectorAll('.group-title')).map((e) => e.textContent);
    expect(titles[4]).toBe('Thematic Dossiers');
    const leaves = container.querySelectorAll<HTMLElement>('.dossier-leaf');
    expect(leaves).toHaveLength(DOSSIERS.length);
    expect(leaves[0]!.dataset.dossierId).toBe(DOSSIERS[0]!.id);
    expect(leaves[0]!.textContent).toBe(DOSSIERS[0]!.title);
    expect(leaves[0]!.getAttribute('role')).toBe('button');
    leaves[0]!.click();
    expect(onDossier).toHaveBeenCalledTimes(1);
    expect(onDossier).toHaveBeenCalledWith(DOSSIERS[0]!.id);
  });

  it('no dossier group when DOSSIERS is empty even if a handler is given', () => {
    const saved = DOSSIERS.splice(0, DOSSIERS.length);
    try {
      renderTree(manifest, container, vi.fn(), vi.fn());
      expect(container.querySelectorAll('.group-title')).toHaveLength(4);
      expect(container.querySelector('.dossier-leaf')).toBeNull();
    } finally {
      DOSSIERS.push(...saved);
    }
  });

  it('multi-part work: label click toggles parts and caret, never auto-selects; leaves call onSelect(work, part, 0, null)', () => {
    const onSelect = vi.fn();
    renderTree(manifest, container, onSelect);
    const label = Array.from(container.querySelectorAll<HTMLElement>('.node-label:not(.leaf)')).find((l) =>
      l.textContent!.includes('Dhammasaṅgaṇī')
    )!;
    const partsUl = label.nextElementSibling as HTMLElement;
    const caret = label.querySelector('.caret') as HTMLElement;
    expect(partsUl.style.display).toBe('none');
    expect(caret.textContent).toBe('▸');
    expect(label.getAttribute('aria-expanded')).toBe('false');
    label.click();
    expect(label.getAttribute('aria-expanded')).toBe('true');
    expect(partsUl.style.display).toBe('block');
    expect(caret.classList.contains('open')).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
    // null part ("ghost") is skipped: 2 real parts only
    const leaves = partsUl.querySelectorAll<HTMLElement>('.node-label.leaf');
    expect(Array.from(leaves).map((l) => l.dataset.partKey)).toEqual(['mula', 'attha']);
    expect(Array.from(leaves).map((l) => l.textContent)).toEqual(['Mūla', 'Aṭṭhakathā']);
    label.click();
    expect(partsUl.style.display).toBe('none');
    expect(caret.classList.contains('open')).toBe(false);
    expect(label.getAttribute('aria-expanded')).toBe('false');
    expect(onSelect).not.toHaveBeenCalled();
    leaves[1]!.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('dhammasangani', 'attha', 0, null);
  });

  it('single-part work: opening the label auto-selects its only part once; closing does not', () => {
    const onSelect = vi.fn();
    renderTree(manifest, container, onSelect);
    const label = Array.from(container.querySelectorAll<HTMLElement>('.node-label:not(.leaf)')).find(
      (l) => l.textContent!.includes('Single Part Work')
    )!;
    label.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('single', 'tika', 0, null);
    label.click();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('keyboard activation (Enter/Space) on labels is wired through makeActivatable', () => {
    const onSelect = vi.fn();
    renderTree(manifest, container, onSelect);
    const leaf = container.querySelector<HTMLElement>('.node-label.leaf[data-work-id="single"]')!;
    expect(leaf.tabIndex).toBe(0);
    leaf.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onSelect).toHaveBeenCalledWith('single', 'tika', 0, null);
  });

  it('a work with no parts renders a label with an empty list and never auto-selects', () => {
    const onSelect = vi.fn();
    renderTree({ groups: { abhidhamma: [{ id: 'e', title: 'Empty', parts: {} }] } } as any, container, onSelect);
    const label = container.querySelector<HTMLElement>('.node-label')!;
    label.click();
    expect((label.nextElementSibling as HTMLElement).style.display).toBe('block');
    expect(onSelect).not.toHaveBeenCalled();
    expect(container.querySelectorAll('.leaf')).toHaveLength(0);
  });

  describe('markActiveLeaf', () => {
    it('marks only the matching leaf, expands every ancestor list and opens carets, clears previous marks', () => {
      renderTree(manifest, container, vi.fn(), vi.fn());
      markActiveLeaf(container, 'dhammasangani', 'attha');
      const active = container.querySelectorAll('.leaf-active');
      expect(active).toHaveLength(1);
      expect((active[0] as HTMLElement).dataset.partKey).toBe('attha');
      const partsUl = active[0]!.closest('ul') as HTMLElement;
      expect(partsUl.style.display).toBe('block');
      const workLi = partsUl.closest('li')!;
      expect(workLi.querySelector('.caret')!.classList.contains('open')).toBe(true);

      markActiveLeaf(container, 'countwork', 'mula');
      const active2 = container.querySelectorAll('.leaf-active');
      expect(active2).toHaveLength(1);
      expect((active2[0] as HTMLElement).dataset.workId).toBe('countwork');
    });

    it('opening a book inside a commentary shelf leaves every caret agreeing with its list', () => {
      renderTree(manifest, container, vi.fn());
      markActiveLeaf(container, 'the-buddhas-path', 'texto');
      const labels = Array.from(container.querySelectorAll<HTMLElement>('.node-label[aria-expanded]'));
      expect(labels.length).toBeGreaterThan(2);
      const opened = labels.filter((l) => l.getAttribute('aria-expanded') === 'true');
      expect(opened.length).toBeGreaterThan(0);
      for (const l of labels) {
        const open = l.getAttribute('aria-expanded') === 'true';
        expect(l.querySelector('.caret')!.classList.contains('open')).toBe(open);
        expect((l.nextElementSibling as HTMLElement).style.display).toBe(open ? 'block' : 'none');
      }
      // only the ancestors of the leaf are open
      const leaf = container.querySelector('.leaf-active')!;
      for (const l of opened) expect(l.nextElementSibling!.contains(leaf)).toBe(true);
    });

    it('unknown leaf: previous mark is cleared and nothing new is marked or expanded', () => {
      renderTree(manifest, container, vi.fn());
      markActiveLeaf(container, 'dhammasangani', 'mula');
      expect(container.querySelectorAll('.leaf-active')).toHaveLength(1);
      markActiveLeaf(container, 'nope', 'mula');
      expect(container.querySelectorAll('.leaf-active')).toHaveLength(0);
    });
  });

  describe('markActiveDossierLeaf', () => {
    it('marks the dossier leaf, clearing any previously active leaf (work or dossier)', () => {
      renderTree(manifest, container, vi.fn(), vi.fn());
      markActiveLeaf(container, 'dhammasangani', 'mula');
      expect(container.querySelectorAll('.leaf-active')).toHaveLength(1);
      markActiveDossierLeaf(container, DOSSIERS[0]!.id);
      const active = container.querySelectorAll<HTMLElement>('.leaf-active');
      expect(active).toHaveLength(1);
      expect(active[0]!.dataset.dossierId).toBe(DOSSIERS[0]!.id);
      markActiveDossierLeaf(container, DOSSIERS[0]!.id);
      expect(container.querySelectorAll('.leaf-active')).toHaveLength(1);
    });

    it('unknown dossier id only clears marks', () => {
      renderTree(manifest, container, vi.fn(), vi.fn());
      markActiveDossierLeaf(container, DOSSIERS[0]!.id);
      markActiveDossierLeaf(container, 'zzz');
      expect(container.querySelectorAll('.leaf-active')).toHaveLength(0);
    });
  });
});
