/** Order of equally good results. A file of its own: the search module keeps the index it has loaded. */
import { describe, expect, it, vi } from 'vitest';
import { initSearchPanel } from '../../src/search';
import { searchIndexFiles, searchResponse } from './search-index-helper';

describe('Search result order', () => {
  it('equally good results are listed in the order of the texts, whatever word matched them', async () => {
    // Two different words match "phass", so the postings are read as segments 0, 2, 1.
    const data = searchIndexFiles([
      { words: 'phassassa', snippet: 'first' },
      { words: 'phassena', snippet: 'second' },
      { words: 'phassassa', snippet: 'third' }
    ]);
    vi.stubGlobal('fetch', async (url: string) => searchResponse(url, data));
    const input = document.createElement('input');
    const results = document.createElement('div');
    initSearchPanel(input, results, () => {});
    input.value = 'phass';
    input.dispatchEvent(new Event('input'));
    await vi.waitFor(() => expect(results.querySelectorAll('.side-item')).toHaveLength(3));
    expect([...results.querySelectorAll('.side-item')].map((n) => n.textContent!.match(/first|second|third/)![0])).toEqual(['first', 'second', 'third']);
  });
});
