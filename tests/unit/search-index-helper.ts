import type { SearchHit, SearchIndex, SearchPostings, SearchRecord } from '../../src/types.js';

export type IndexedSegment = Partial<SearchHit> & { words: string };

const plain = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '');

/** The files that scripts/build_search_index.py would write for a few segments, by name. */
export function searchIndexFiles(segments: IndexedSegment[], blockSize = 2): Record<string, unknown> {
  const index: SearchIndex = { version: 2, blockSize, blocks: Math.ceil(segments.length / blockSize), parts: [], shards: {} };
  const files: Record<string, unknown> = { 'index.json': index };
  const last = new Map<string, number>();
  segments.forEach(({ words, workId = 'w', partKey = 'p', chunk = 0, segId = 1, snippet = words }, n) => {
    let part = index.parts.findIndex(([w, p]) => w === workId && p === partKey);
    if (part < 0) part = index.parts.push([workId, partKey]) - 1;
    const block = (files[`segments_${Math.floor(n / blockSize)}.json`] ??= []) as SearchRecord[];
    block.push([part, chunk, segId, snippet]);
    for (const word of new Set(words.toLowerCase().split(' '))) {
      const letter = plain(word)[0]!;
      index.shards[letter] = `tokens_${letter}.json`;
      const postings = (files[`tokens_${letter}.json`] ??= {}) as SearchPostings;
      (postings[word] ??= []).push(n - (last.get(word) ?? 0));
      last.set(word, n);
    }
  });
  return files;
}

/** The answer for a request to the search index, or undefined for any other address. */
export function searchResponse(url: string, files: Record<string, unknown>): Response | undefined {
  const name = /data\/search\/(.+)$/.exec(url)?.[1];
  if (!name) return undefined;
  return name in files ? new Response(JSON.stringify(files[name])) : new Response('missing', { status: 404 });
}
