import { hkdfSync } from 'node:crypto';

import { deriveKey } from './derive-key';

describe('deriveKey', () => {
  const secret = 'a-long-random-secret-for-testing-only';

  it('derives a 32-byte key by default', () => {
    expect(deriveKey(secret, 'cookies')).toHaveLength(32);
  });

  it('gives the same key for the same secret and purpose', () => {
    expect(deriveKey(secret, 'cookies').equals(deriveKey(secret, 'cookies'))).toBe(true);
  });

  it('gives unrelated keys for different purposes, secrets and salts', () => {
    const key = deriveKey(secret, 'cookies');

    expect(key.equals(deriveKey(secret, 'tokens'))).toBe(false);
    expect(key.equals(deriveKey(`${secret}!`, 'cookies'))).toBe(false);
    expect(key.equals(deriveKey(secret, 'cookies', { salt: 'salt' }))).toBe(false);
  });

  it('derives keys of the given length', () => {
    expect(deriveKey(secret, 'cookies', { length: 64 })).toHaveLength(64);
  });

  it('is HKDF-SHA256 with the purpose as info and an empty salt', () => {
    const expected = Buffer.from(hkdfSync('sha256', secret, Buffer.alloc(0), 'cookies', 32));

    expect(deriveKey(secret, 'cookies').equals(expected)).toBe(true);
  });

  it('accepts binary secrets', () => {
    expect(deriveKey(Buffer.from(secret), 'cookies').equals(deriveKey(secret, 'cookies'))).toBe(true);
  });
});
