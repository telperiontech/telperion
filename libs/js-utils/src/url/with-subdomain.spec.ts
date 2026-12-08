import { withSubdomain } from './with-subdomain';

describe('withSubdomain', () => {
  it.each([
    ['https://example.com', 'acme', 'https://acme.example.com'],
    ['https://example.com/', 'acme', 'https://acme.example.com'],
    ['https://example.com/auth/callback', 'acme', 'https://acme.example.com/auth/callback'],
    ['https://example.com/app/', 'acme', 'https://acme.example.com/app'],
    ['https://example.com:8443/a?b=1#c', 'acme', 'https://acme.example.com:8443/a?b=1#c'],
    ['https://app.example.com', 'acme', 'https://acme.app.example.com'],
    ['http://localhost:3000', 'acme', 'http://acme.localhost:3000'],
  ])('puts the label in front of the host of %j', (url, label, expected) => {
    expect(withSubdomain(url, label)).toBe(expected);
  });

  it.each([null, undefined, ''])('returns the URL as it is without a label (%j)', label => {
    expect(withSubdomain('https://example.com/', label)).toBe('https://example.com/');
    expect(withSubdomain('not a url', label)).toBe('not a url');
  });

  it('throws for a relative URL with a label', () => {
    expect(() => withSubdomain('/auth', 'acme')).toThrow();
  });
});
