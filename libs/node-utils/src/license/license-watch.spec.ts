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
