import { describe, it, expect, vi } from 'vitest';
import { renderTree } from '../../src/tree.js';

function work(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    title: id,
    parts: { texto: { label: 'Texto', count: 1, files: ['t__0.json'], toc: [{ id: 1, rend: 'chapter', text: '1. X' }] } },
    ...extra,
  };
}

describe('tree.ts: commentary grouping and collapsing', () => {
  it('groups emphasised works under their emphasis, lists the rest under the author, and toggles the author', () => {
    const manifest = {
      groups: {
        comentarios: [
          work('c-vip', { author: 'Autor A', emphasis: 'vipassana' }),
          work('c-plain', { author: 'Autor A' }),
          work('c-solo'),
        ],
      },
    } as any;
    const c = document.createElement('div');
    renderTree(manifest, c, vi.fn());

    const authorLabel = Array.from(c.querySelectorAll<HTMLElement>('.node-label')).find(
      (l) => (l.textContent ?? '').includes('Autor A')
    )!;
    const authorUl = authorLabel.parentElement!.querySelector('ul') as HTMLUListElement;
    expect(authorUl.style.display).toBe('none');

    authorLabel.click();
    expect(authorUl.style.display).toBe('block');
    expect(authorLabel.parentElement!.querySelector('.caret')!.classList.contains('open')).toBe(true);
    expect(authorUl.querySelector('[data-work-id="c-plain"]')).not.toBeNull();

    authorLabel.click();
    expect(authorUl.style.display).toBe('none');
    expect(authorLabel.parentElement!.querySelector('.caret')!.classList.contains('open')).toBe(false);
  });
});
