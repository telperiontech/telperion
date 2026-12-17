// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://app.example.com/pay?checkout=secret" }
import { describe, expect, it } from 'vitest';

import { browserPage } from './browser-page';

describe('browserPage', () => {
  it("reads the document's origin and the referrer's origin, and uses its window as globals", () => {
    Object.defineProperty(document, 'referrer', { value: 'https://search.example.com/?q=x', configurable: true });

    const page = browserPage(document);

    expect(page.origin).toBe('https://app.example.com');
    expect(page.referrer).toBe('https://search.example.com');
    expect(page.globals).toBe(window);
  });

  it('loads scripts into the document and expires its cookies', () => {
    const page = browserPage(document);

    void page.loadScript('https://cdn.example.com/tag.js').catch(() => undefined);
    document.cookie = '_ga=1; Path=/';
    page.expireCookies(/^_ga/);

    expect(document.head.querySelector('script')?.src).toBe('https://cdn.example.com/tag.js');
    expect(document.cookie).toBe('');
  });
});
