import { describe, it, expect } from 'vitest';
import { linkifyText } from '../../src/export.js';

describe('export.ts: glossary links in translations', () => {
  const terms = new Map([
    ['the', 'glossary.xhtml#t1'],
    ['sati', 'glossary.xhtml#t2'],
  ]);

  it('links a glossary term in the original text', () => {
    expect(linkifyText('the mind', terms, 'glossary.xhtml', false)).toContain('>the</a>');
  });

  it('does not link a short, unsafe word inside a translation', () => {
    const out = linkifyText('the mind', terms, 'glossary.xhtml', true);
    expect(out).not.toContain('glossref');
    expect(out).toContain('the');
  });

  it('links a Pāli term inside a translation, since its diacritics make it safe', () => {
    expect(linkifyText('sati here', terms, 'glossary.xhtml', true)).toContain('>sati</a>');
  });
});
