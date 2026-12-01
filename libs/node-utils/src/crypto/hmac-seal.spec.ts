import { createHmac, randomBytes } from 'node:crypto';

import { HmacSeal } from './hmac-seal';

describe('HmacSeal', () => {
  const key = randomBytes(32);
  const seal = new HmacSeal(key);

  afterEach(() => {
    jest.useRealTimers();
  });

  it('opens what it sealed', () => {
    const value = { clientId: 'web', scopes: ['openid'], nested: { n: 1 } };

    expect(seal.open(seal.seal(value))).toEqual(value);
  });

  it('seals any JSON value', () => {
    expect(seal.open(seal.seal('text'))).toBe('text');
    expect(seal.open(seal.seal(42))).toBe(42);
    expect(seal.open(seal.seal(null))).toBeNull();
    expect(seal.open(seal.seal([1, 2]))).toEqual([1, 2]);
  });

  it('produces base64url(json).base64url(hmac), readable without the key', () => {
    const sealed = seal.seal({ a: 1 });
    const [payload, signature] = sealed.split('.');

    expect(JSON.parse(Buffer.from(payload!, 'base64url').toString())).toEqual({ v: { a: 1 } });
    expect(signature).toBe(createHmac('sha256', key).update(payload!).digest('base64url'));
  });

  it('returns null for altered values', () => {
    const [, signature] = seal.seal({ admin: false }).split('.');
    const forged = Buffer.from(JSON.stringify({ v: { admin: true } })).toString('base64url');

    expect(seal.open(`${forged}.${signature}`)).toBeNull();
  });

  it('returns null for values sealed with another key', () => {
    expect(seal.open(new HmacSeal(randomBytes(32)).seal('x'))).toBeNull();
  });

  it('returns null for missing and malformed input', () => {
    [undefined, null, '', 'abc', 'a.b.c', '.', 'abc.', '.abc', 'a b.c', `${seal.seal('x')}.extra`].forEach(input =>
      expect(seal.open(input)).toBeNull(),
    );
  });

  it('returns null for signed payloads that are not its envelope', () => {
    const payload = Buffer.from('not json').toString('base64url');
    const signature = createHmac('sha256', key).update(payload).digest('base64url');
    const noEnvelope = Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url');

    expect(seal.open(`${payload}.${signature}`)).toBeNull();
    expect(seal.open(`${noEnvelope}.${createHmac('sha256', key).update(noEnvelope).digest('base64url')}`)).toBeNull();
  });

  it('opens until the value expires', () => {
    jest.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });

    const sealed = seal.seal('x', { expiresIn: 60_000 });

    jest.advanceTimersByTime(59_000);
    expect(seal.open(sealed)).toBe('x');

    jest.advanceTimersByTime(1_000);
    expect(seal.open(sealed)).toBeNull();
  });

  it('opens values of every key, and seals with the first one', () => {
    const oldKey = randomBytes(32);
    const newKey = randomBytes(32);
    const old = new HmacSeal(oldKey).seal('old');
    const rotating = new HmacSeal([newKey, oldKey]);

    expect(rotating.open(old)).toBe('old');
    expect(new HmacSeal(newKey).open(rotating.seal('new'))).toBe('new');
  });

  it('accepts string keys', () => {
    const secret = 'a-string-secret-of-at-least-32-bytes!';

    expect(new HmacSeal(secret).open(new HmacSeal(Buffer.from(secret)).seal('x'))).toBe('x');
  });

  it('rejects missing and short keys', () => {
    expect(() => new HmacSeal([])).toThrow(RangeError);
    expect(() => new HmacSeal(randomBytes(31))).toThrow(RangeError);
    expect(() => new HmacSeal([randomBytes(32), 'short'])).toThrow(RangeError);
  });
});
