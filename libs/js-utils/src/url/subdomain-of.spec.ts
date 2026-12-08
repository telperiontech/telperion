import { subdomainOf } from './subdomain-of';
import { withSubdomain } from './with-subdomain';

describe('subdomainOf', () => {
  it('reads the label of a host under the base domain', () => {
    expect(subdomainOf('acme.example.com', 'example.com')).toBe('acme');
    expect(subdomainOf('team-2.example.com', 'example.com')).toBe('team-2');
  });

  it('compares case-insensitively and returns the label in lower case', () => {
    expect(subdomainOf('ACME.Example.com', 'example.COM')).toBe('acme');
    expect(subdomainOf('EXAMPLE.com', 'example.com')).toBeNull();
  });

  it('returns null for the base domain itself', () => {
    expect(subdomainOf('example.com', 'example.com')).toBeNull();
  });

  it.each([
    'example.org',
    'notexample.com',
    'a.b.example.com',
    '.example.com',
    '-acme.example.com',
    'acme-.example.com',
    'ac_me.example.com',
    `${'a'.repeat(64)}.example.com`,
    'example.com.evil.test',
    '',
  ])('returns undefined for %j', host => {
    expect(subdomainOf(host, 'example.com')).toBeUndefined();
  });

  it('is the inverse of withSubdomain', () => {
    const { hostname } = new URL(withSubdomain('https://example.com/auth', 'acme'));

    expect(subdomainOf(hostname, 'example.com')).toBe('acme');
  });
});
