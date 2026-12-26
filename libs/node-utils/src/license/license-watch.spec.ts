import { of, Subject, VirtualTimeScheduler } from 'rxjs';

import { LicenseKey, type LicenseTerms } from './license-key';
import { type LicenseStatus, LicenseWatch } from './license-watch';

const DAY = 24 * 60 * 60 * 1000;
const seconds = (ms: number) => Math.floor(ms / 1000);

interface TestLicense extends LicenseTerms {
  customer: string;
}

const vendor = LicenseKey.generateKeyPair();
const other = LicenseKey.generateKeyPair();

function parse(payload: LicenseTerms & Record<string, unknown>): TestLicense {
  if (typeof payload['customer'] !== 'string') throw new Error('customer must be a string');

  return payload as unknown as TestLicense;
}

/** A key of a license issued at the epoch (virtual time 0), valid for `days` */
function keyFor(days: number, customer = 'Acme', privateKey = vendor.privateKey): string {
  return LicenseKey.sign({ customer, issuedAt: 0, validUntil: seconds(days * DAY) }, privateKey);
}

/** A status as `[virtual day, state, problem or customer]` */
function summary(scheduler: VirtualTimeScheduler, status: LicenseStatus<TestLicense>): [number, string, string | null] {
  return [scheduler.now() / DAY, status.state, status.error?.problem ?? status.license?.customer ?? null];
}

describe('LicenseWatch.status', () => {
  const options = { trustedKeys: [vendor.publicKey], parse, now: 0 };

  it('is valid with the parsed license for a key that verifies', () => {
    expect(LicenseWatch.status(keyFor(30), options)).toEqual({ state: 'valid', license: expect.objectContaining({ customer: 'Acme' }), error: null });
  });

  it.each([null, undefined, '', '  \n'])('is missing for %j', key => {
    expect(LicenseWatch.status(key, options)).toEqual({ state: 'missing', license: null, error: null });
  });

  it.each([
    ['malformed', 'not-a-key'],
    ['untrusted', keyFor(30, 'Acme', other.privateKey)],
    ['expired', keyFor(-1)],
  ])('is invalid (%s) without throwing', (problem, key) => {
    expect(LicenseWatch.status(key, options)).toMatchObject({ state: 'invalid', license: null, error: { problem } });
  });

  it('keeps the license of an expired key as expiredLicense, and of no other', () => {
    const forged = `${keyFor(-1).split('.')[0]}.${keyFor(30).split('.')[1]}`;

    expect(LicenseWatch.status(keyFor(-1), options)).toMatchObject({ license: null, expiredLicense: { customer: 'Acme', validUntil: seconds(-DAY) } });
    expect(LicenseWatch.status(keyFor(-1, 'Acme', other.privateKey), options)).toMatchObject({ error: { problem: 'untrusted' }, expiredLicense: null });
    expect(LicenseWatch.status(forged, options)).toMatchObject({ error: { problem: 'untrusted' }, expiredLicense: null });
  });

  it('is still expired, without expiredLicense, when parse cannot read the ended license', () => {
    const unreadable = LicenseKey.sign({ issuedAt: 0, validUntil: -1 }, vendor.privateKey);

    expect(LicenseWatch.status(unreadable, options)).toMatchObject({ state: 'invalid', error: { problem: 'expired' }, expiredLicense: null });
  });

  it('is in grace from the end of the license until the grace period ran out', () => {
    const key = keyFor(30);
    const at = (now: number) => LicenseWatch.status(key, { ...options, grace: 14 * DAY, now });

    expect(at(30 * DAY - 1).state).toBe('valid');
    expect(at(30 * DAY)).toEqual({
      state: 'grace',
      license: expect.objectContaining({ customer: 'Acme' }),
      graceUntil: seconds(44 * DAY),
      error: null,
    });
    expect(at(44 * DAY - 1).state).toBe('grace');
    expect(at(44 * DAY)).toMatchObject({ state: 'invalid', error: { problem: 'expired' }, expiredLicense: { customer: 'Acme' } });
  });

  it('gives no grace to a key that never verified', () => {
    expect(LicenseWatch.status(keyFor(-1, 'Acme', other.privateKey), { ...options, grace: 14 * DAY })).toMatchObject({
      state: 'invalid',
      error: { problem: 'untrusted' },
    });
  });
});

describe('LicenseWatch.watch', () => {
  const options = { trustedKeys: [vendor.publicKey], parse, recheckEvery: DAY };

  it('emits the status at once, then an expiry found by a re-check, and stops re-checking', () => {
    const scheduler = new VirtualTimeScheduler(undefined, 30 * DAY);
    const seen: ReturnType<typeof summary>[] = [];
    let completed = false;

    LicenseWatch.watch(of(keyFor(2.5)), { ...options, scheduler }).subscribe({
      next: status => seen.push(summary(scheduler, status)),
      complete: () => (completed = true),
    });
    scheduler.flush();

    expect(seen).toEqual([
      [0, 'valid', 'Acme'],
      [3, 'invalid', 'expired'],
    ]);
    expect(completed).toBe(true);
  });

  it('emits grace, then the expiry once the grace period ran out', () => {
    const scheduler = new VirtualTimeScheduler(undefined, 30 * DAY);
    const seen: ReturnType<typeof summary>[] = [];

    LicenseWatch.watch(of(keyFor(2.5)), { ...options, grace: 3 * DAY, scheduler }).subscribe(status => seen.push(summary(scheduler, status)));
    scheduler.flush();

    expect(seen).toEqual([
      [0, 'valid', 'Acme'],
      [3, 'grace', 'Acme'],
      [6, 'invalid', 'expired'],
    ]);
  });

  it('follows the keys: verifies each new one, ignores repeats and reports a removed one as missing', () => {
    const scheduler = new VirtualTimeScheduler(undefined, 30 * DAY);
    const keys = new Subject<string | null>();
    const seen: ReturnType<typeof summary>[] = [];
    const first = keyFor(365);

    LicenseWatch.watch(keys, { ...options, scheduler }).subscribe(status => seen.push(summary(scheduler, status)));
    [
      [0, null],
      [1 * DAY, first],
      [2 * DAY, ` ${first} `],
      [3 * DAY, keyFor(365, 'Globex', other.privateKey)],
      [4 * DAY, keyFor(365, 'Initech')],
      [5 * DAY, ''],
    ].forEach(([at, key]) => scheduler.schedule(() => keys.next(key as string | null), at as number));
    scheduler.flush();

    expect(seen).toEqual([
      [0, 'missing', null],
      [1, 'valid', 'Acme'],
      [3, 'invalid', 'untrusted'],
      [4, 'valid', 'Initech'],
      [5, 'missing', null],
    ]);
  });

  it('emits a valid license once while the re-checks find it valid', () => {
    const scheduler = new VirtualTimeScheduler(undefined, 10 * DAY);
    const seen: LicenseStatus<TestLicense>[] = [];
    const subscription = LicenseWatch.watch(of(keyFor(365)), { ...options, scheduler }).subscribe(status => seen.push(status));
    scheduler.flush();
    subscription.unsubscribe();

    expect(seen.map(status => status.state)).toEqual(['valid']);
  });
});
