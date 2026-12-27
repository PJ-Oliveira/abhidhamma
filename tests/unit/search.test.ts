import { describe, it, expect, vi, beforeEach } from 'vitest';
import { initSearchPanel } from '../../src/search';
import { searchIndexFiles, searchResponse } from './search-index-helper';

const files = searchIndexFiles([
  { words: "citta", snippet: "Snippet about Citta 1", workId: "w1", partKey: "p1", segId: 10 },
  { words: "citta", snippet: "Snippet about Citta 2", workId: "w1", partKey: "p1", segId: 20 },
  { words: "ārammaṇa", snippet: "Ārammaṇapaccayo snippet", workId: "patthana", partKey: "mula", segId: 5 },
  { words: "última", snippet: "Realidade última snippet", workId: "dhammasangani", partKey: "mula", segId: 8 }
]);

describe('Search Module', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => searchResponse(url, files));
  });

  it('initSearchPanel should render search results', async () => {
    const input = document.createElement('input');
    const results = document.createElement('div');
    
    let openedHit = null;
    initSearchPanel(input, results, (hit) => {
      openedHit = hit;
    });

    // Type query
    input.value = "citta";
    input.dispatchEvent(new Event('input'));
    
    // Wait for debounce and fetch
    await new Promise(r => setTimeout(r, 400));
    
    expect(results.innerHTML).toContain('Snippet about Citta 1');
    expect(results.innerHTML).toContain('Snippet about Citta 2');

    // Test click on result
    const firstHitDiv = results.querySelector('.side-item') as HTMLElement;
    expect(firstHitDiv).not.toBeNull();
    firstHitDiv.click();
    
    expect(openedHit).toBeDefined();
    expect((openedHit as any).segId).toBe(10);
  });

  it('initSearchPanel should show no results for unknown shard', async () => {
    const input = document.createElement('input');
    const results = document.createElement('div');
    
    initSearchPanel(input, results, () => {});

    input.value = "unknownword";
    input.dispatchEvent(new Event('input'));
    
    await new Promise(r => setTimeout(r, 400));
    
    expect(results.innerHTML).toContain('side-empty');
  });

  it('initSearchPanel should resolve shards starting with Pāli diacritics and PT/ES accents', async () => {
    const input = document.createElement('input');
    const results = document.createElement('div');
    initSearchPanel(input, results, () => {});

    input.value = "ārammaṇa";
    input.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 350));
    expect(results.innerHTML).toContain('Ārammaṇapaccayo snippet');

    input.value = "Última";
    input.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 350));
    expect(results.innerHTML).toContain('Realidade última snippet');

    // No segment has both words: those with one of them are listed
    input.value = "citta ārammaṇa";
    input.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 350));
    expect(results.querySelectorAll('.side-item').length).toBe(3);
  });
});
