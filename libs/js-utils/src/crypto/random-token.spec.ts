import { base64UrlToBytes } from '../bytes/base64-url-to-bytes';
import { randomToken } from './random-token';

describe('Random Token Function', () => {
  it('should give 32 random bytes as 43 base64url characters by default', () => {
    expect(randomToken()).toMatch(/^[\w-]{43}$/);
    expect(base64UrlToBytes(randomToken())).toHaveLength(32);
  });

  it.each([[1, 2], [16, 22], [48, 64]])('should give %i bytes as %i characters without padding', (bytes, length) => {
    expect(randomToken(bytes)).toMatch(new RegExp(`^[\\w-]{${length}}$`));
  });

  it('should give another token on every call', () => {
    expect(new Set(Array.from({ length: 100 }, () => randomToken())).size).toBe(100);
  });

  it.each([0, -1, 1.5, NaN, Infinity, 65_537])('should refuse %s bytes', bytes => {
    expect(() => randomToken(bytes)).toThrow(RangeError);
  });
});
