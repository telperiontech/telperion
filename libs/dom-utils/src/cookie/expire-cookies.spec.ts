// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://app.example.com/page" }
import { afterEach, describe, expect, it } from 'vitest';

import { expireCookies } from './expire-cookies';

describe('expireCookies', () => {
  const names = () => document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(Boolean).sort();

  afterEach(() => expireCookies(/./, { paths: ['/', '/app'] }));

  it('expires host-only cookies and cookies of the parent domain', () => {
    document.cookie = '_ga=GA1.1.1; Path=/';
    document.cookie = '_ga_ABC=GS1.1.1; Path=/; Domain=example.com';
    document.cookie = 'session=s1; Path=/';

    expect(expireCookies(/^_ga(_|$)/).sort()).toEqual(['_ga', '_ga_ABC']);
    expect(names()).toEqual(['session']);
  });

  it('matches a name exactly', () => {
    document.cookie = 'a.b=1; Path=/';
    document.cookie = 'aXb=2; Path=/';

    expect(expireCookies('a.b')).toEqual(['a.b']);
    expect(names()).toEqual(['aXb']);
  });

  it('expires cookies of the given paths', () => {
    document.cookie = 'pref=1; Path=/app';

    expireCookies('pref');
    expect(document.cookie).toBe('');

    // A cookie of /app is only visible on /app pages, so it is not listed at / and needs its path
    history.pushState(null, '', '/app/page');
    document.cookie = 'pref=1; Path=/app';
    expireCookies('pref', { paths: ['/', '/app'] });
    expect(names()).toEqual([]);
  });

  it('returns no names when nothing matches', () => {
    expect(expireCookies('missing')).toEqual([]);
  });
});
