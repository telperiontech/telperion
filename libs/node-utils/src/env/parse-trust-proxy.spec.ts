import { parseTrustProxy } from './parse-trust-proxy';

describe('parseTrustProxy', () => {
  it.each([undefined, '', '   ', '\t\n'])('should return undefined for %j', value => {
    expect(parseTrustProxy(value)).toBeUndefined();
  });

  it('should parse booleans', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy(' true ')).toBe(true);
  });

  it('should parse hop counts', () => {
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy(' 3 ')).toBe(3);
    expect(parseTrustProxy('0')).toBe(0);
  });

  it('should pass other values through, trimmed', () => {
    expect(parseTrustProxy('loopback, uniquelocal')).toBe('loopback, uniquelocal');
    expect(parseTrustProxy(' 10.0.0.0/8, 172.16.0.0/12 ')).toBe('10.0.0.0/8, 172.16.0.0/12');
    expect(parseTrustProxy('True')).toBe('True');
    expect(parseTrustProxy('-1')).toBe('-1');
  });
});
