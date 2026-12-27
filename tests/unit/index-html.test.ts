import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

describe('the script inside index.html', () => {
  it('keeps the offer to install the app that comes before the app has loaded', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const code = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
    const page: Record<string, any> = { addEventListener: (type: string, listener: unknown) => (page[type] = listener) };
    new Function('window', 'document', code)(page, document);
    expect(page.__deferredPwaPrompt).toBeNull();

    document.body.innerHTML = '';
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    page.beforeinstallprompt(offer);
    expect([offer.defaultPrevented, page.__deferredPwaPrompt === offer]).toEqual([true, true]);
    document.body.innerHTML = '<div id="pwa-install-container" style="display:none"></div>';
    page.beforeinstallprompt(offer);
    expect(document.getElementById('pwa-install-container')!.style.display).toBe('block');
  });
});
