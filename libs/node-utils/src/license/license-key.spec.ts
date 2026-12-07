import { sign } from 'node:crypto';

import { VirtualTimeScheduler } from 'rxjs';

import { LicenseError } from './license-error';
import { LicenseKey, type LicenseTerms } from './license-key';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 7);
const seconds = (ms: number) => Math.floor(ms / 1000);

interface TestLicense extends LicenseTerms {
  customer: string;
}

const vendor = LicenseKey.generateKeyPair();
const other = LicenseKey.generateKeyPair();

function license(overrides: Partial<TestLicense> = {}): TestLicense {
  return { customer: 'Acme', issuedAt: seconds(NOW - DAY), validUntil: seconds(NOW + 30 * DAY), ...overrides };
}

function parse(payload: LicenseTerms & Record<string, unknown>): TestLicense {
  if (typeof payload['customer'] !== 'string') throw new Error('customer must be a string');

  return payload as unknown as TestLicense;
}

const options = { trustedKeys: [vendor.publicKey], parse, now: NOW };

function problemOf(attempt: () => unknown): string {
  try {
    attempt();
  } catch (error) {
    return (error as LicenseError).problem;
  }

  return 'none';
}

describe('LicenseKey.generateKeyPair', () => {
  it('gives a raw 32-byte base64url public key and a PKCS#8 PEM private key', () => {
    expect(Buffer.from(vendor.publicKey, 'base64url')).toHaveLength(32);
    expect(vendor.privateKey).toMatch(/^-----BEGIN PRIVATE KEY-----/);
  });
});

describe('LicenseKey.verify', () => {
  it('returns the payload of a valid key', () => {
    const key = LicenseKey.sign(license(), vendor.privateKey);

    expect(LicenseKey.verify(key, options)).toEqual(license());
  });

  it('ignores whitespace around the key', () => {
    const key = LicenseKey.sign(license(), vendor.privateKey);

    expect(LicenseKey.verify(` ${key}\n`, options).customer).toBe('Acme');
  });

  it('accepts a key signed with any of the trusted keys', () => {
    const key = LicenseKey.sign(license(), vendor.privateKey);

    expect(LicenseKey.verify(key, { ...options, trustedKeys: [other.publicKey, vendor.publicKey] }).customer).toBe('Acme');
  });

  it('refuses a tampered payload', () => {
    const [, signature] = LicenseKey.sign(license(), vendor.privateKey).split('.');
    const forged = Buffer.from(JSON.stringify(license({ customer: 'Mallory' }))).toString('base64url');

    expect(problemOf(() => LicenseKey.verify(`${forged}.${signature}`, options))).toBe('untrusted');
  });

  it('refuses a key signed with another key', () => {
    const key = LicenseKey.sign(license(), other.privateKey);

    expect(problemOf(() => LicenseKey.verify(key, options))).toBe('untrusted');
  });

  it('refuses every key when no key is trusted', () => {
    const key = LicenseKey.sign(license(), vendor.privateKey);

    expect(problemOf(() => LicenseKey.verify(key, { ...options, trustedKeys: [] }))).toBe('untrusted');
  });

  it('refuses an expired key, and one that expires at this very moment', () => {
    const expired = LicenseKey.sign(license({ validUntil: seconds(NOW - DAY) }), vendor.privateKey);
    const expiring = LicenseKey.sign(license({ validUntil: seconds(NOW) }), vendor.privateKey);

    expect(problemOf(() => LicenseKey.verify(expired, options))).toBe('expired');
    expect(problemOf(() => LicenseKey.verify(expiring, options))).toBe('expired');
  });

  it.each([undefined, '', 'abc', 'a.b.c', 'a b.c', `${'x'.repeat(10)}.${'y'.repeat(10)}`])('refuses the malformed key %j', (key) => {
    expect(problemOf(() => LicenseKey.verify(key, options))).toBe('malformed');
  });

  it('refuses a signed payload without numeric terms, or one the parser rejects', () => {
    const signed = (payload: object) => LicenseKey.sign(payload as LicenseTerms, vendor.privateKey);

    expect(problemOf(() => LicenseKey.verify(signed({ customer: 'Acme', validUntil: 'soon', issuedAt: 1 }), options))).toBe('invalid-payload');
    expect(problemOf(() => LicenseKey.verify(signed(license({ customer: 42 as unknown as string })), options))).toBe('invalid-payload');
  });

  it('refuses a signed payload that is not JSON', () => {
    const bytes = Buffer.from('not json');
    const key = `${bytes.toString('base64url')}.${sign(null, bytes, vendor.privateKey).toString('base64url')}`;

    expect(problemOf(() => LicenseKey.verify(key, options))).toBe('invalid-payload');
  });

  it('throws a LicenseError that never contains the key', () => {
    const key = LicenseKey.sign(license({ validUntil: seconds(NOW - DAY) }), vendor.privateKey);

    expect(() => LicenseKey.verify(key, options)).toThrow(LicenseError);
    expect(() => LicenseKey.verify(key, options)).toThrow(expect.objectContaining({ message: expect.not.stringContaining(key.slice(0, 20)) }));
  });
});

describe('LicenseKey.recheck', () => {
  it('emits once, at the first check after the license expired, then completes', () => {
    // Virtual time starts at the epoch: the license runs out 2.5 days later, so the third daily check finds it
    const scheduler = new VirtualTimeScheduler();
    const key = LicenseKey.sign(license({ issuedAt: 0, validUntil: seconds(2.5 * DAY) }), vendor.privateKey);
    const seen: [number, string][] = [];
    const complete = jest.fn();

    LicenseKey.recheck(key, { trustedKeys: [vendor.publicKey], parse }, DAY, scheduler).subscribe({
      next: (error) => seen.push([scheduler.now(), error.problem]),
      complete,
    });
    scheduler.flush();

    expect(seen).toEqual([[3 * DAY, 'expired']]);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('stays silent while the license is valid', () => {
    const scheduler = new VirtualTimeScheduler(undefined, 10 * DAY);
    const key = LicenseKey.sign(license({ issuedAt: 0, validUntil: seconds(365 * DAY) }), vendor.privateKey);
    const seen: LicenseError[] = [];
    const subscription = LicenseKey.recheck(key, { trustedKeys: [vendor.publicKey], parse }, DAY, scheduler).subscribe((error) => seen.push(error));
    scheduler.flush();
    subscription.unsubscribe();

    expect(seen).toEqual([]);
  });
});
