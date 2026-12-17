import { describe, expect, it } from 'vitest';

import { pageView } from './page-view';
import { referrerOrigin } from './referrer-origin';

describe('pageView', () => {
  it('uses the route pattern as path, address and title', () => {
    expect(pageView('https://app.example.com', '/drops/:id')).toEqual({ path: '/drops/:id', location: 'https://app.example.com/drops/:id', title: '/drops/:id' });
  });
});

describe('referrerOrigin', () => {
  it('keeps the origin only', () => {
    expect(referrerOrigin('https://search.example.com/results?q=private#x')).toBe('https://search.example.com');
  });

  it("reads none, an opaque origin and an address that does not parse as ''", () => {
    expect(referrerOrigin('')).toBe('');
    expect(referrerOrigin('about:blank')).toBe('');
    expect(referrerOrigin('not a url')).toBe('');
  });
});
