import { issueToken } from './issue-token';
import { sha256 } from './sha256';

describe('issueToken', () => {
  it('puts 32 random bytes behind the prefix', () => {
    expect(issueToken('acme_').token).toMatch(/^acme_[A-Za-z0-9_-]{43}$/);
  });

  it('gives the hash the token is found by', () => {
    const { token, hash } = issueToken('acme_');

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(sha256(token, 'hex'));
  });

  it('gives the prefix with the first four random characters, whatever its length', () => {
    ['', 'k_', 'acme_live_'].forEach(prefix => {
      const issued = issueToken(prefix);

      expect(issued.prefix).toBe(issued.token.slice(0, prefix.length + 4));
      expect(issued.prefix).toHaveLength(prefix.length + 4);
    });
  });

  it('gives another token every time', () => {
    expect(new Set(Array.from({ length: 100 }, () => issueToken('acme_').token)).size).toBe(100);
  });
});
