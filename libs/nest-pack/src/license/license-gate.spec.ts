import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { hours } from '@telperion/js-utils/time';
import { LicenseKey, type LicenseTerms } from '@telperion/node-utils/license';
import { VirtualTimeScheduler } from 'rxjs';

import { LicenseGate } from './license-gate';
import type { LicenseRequirement } from './license-requirement';

interface TestLicense extends LicenseTerms {
  customer: string;
}

describe('LicenseGate', () => {
  const { publicKey, privateKey } = LicenseKey.generateKeyPair();
  const other = LicenseKey.generateKeyPair();
  // Every check runs on a virtual clock that starts at 0: keys are valid for `validFor` seconds from then
  const key = (validFor: number, signer = privateKey) =>
    LicenseKey.sign<TestLicense>({ customer: 'Acme', issuedAt: 0, validUntil: validFor }, signer);
  const requirement = (
    licenseKey: string | undefined,
    required: boolean,
    scheduler = new VirtualTimeScheduler(),
  ): LicenseRequirement<TestLicense> => ({
    key: licenseKey,
    required,
    trustedKeys: [publicKey],
    parse: payload => ({ ...payload, customer: String(payload['customer']) }),
    licensee: ({ customer }) => customer,
    scheduler,
  });
  const logger = () => ({ log: vi.fn<(message: string) => void>(), fatal: vi.fn<(message: string) => void>() });
  const app = () => ({ close: vi.fn(() => Promise.resolve()) });

  afterEach(() => {
    process.exitCode = undefined;
  });

  it('starts a service with a valid key and names the licensee and the end of the license', async () => {
    const log = logger();
    const service = app();

    await expect(LicenseGate.run(() => Promise.resolve(service), requirement(key(3600), true), log)).resolves.toBe(service);
    expect(log.log).toHaveBeenCalledWith('Licensed to Acme until 1970-01-01T01:00:00.000Z');
    expect(log.fatal).not.toHaveBeenCalled();
  });

  it('never logs the key', async () => {
    const log = logger();
    const licenseKey = key(3600);

    await LicenseGate.run(() => Promise.resolve(app()), requirement(licenseKey, true), log);
    expect([...log.log.mock.calls, ...log.fatal.mock.calls].join()).not.toContain(licenseKey.split('.')[0]);
  });

  it('starts a service without a key only when none is required', async () => {
    const log = logger();

    await expect(LicenseGate.run(() => Promise.resolve(app()), requirement(undefined, false), log)).resolves.toBeDefined();
    await expect(LicenseGate.run(() => Promise.resolve(app()), requirement('  ', false), log)).resolves.toBeDefined();
    expect(log.log).toHaveBeenCalledWith('No license key: running without a license (none is required)');

    const start = vi.fn(() => Promise.resolve(app()));

    await expect(LicenseGate.run(start, requirement(undefined, true), log)).rejects.toBe(LicenseGate.MISSING);
    expect(LicenseGate.MISSING.problem).toBe('malformed');
    expect(start).not.toHaveBeenCalled();
    expect(log.fatal).toHaveBeenCalledWith(expect.stringContaining('License refused (malformed)'));
  });

  it('refuses to start with an expired, foreign, tampered or malformed key, required or not', async () => {
    const [payload, signature] = key(3600).split('.');
    const tampered = `${Buffer.from(JSON.stringify({ customer: 'Other', issuedAt: 0, validUntil: 99_999 })).toString('base64url')}.${signature}`;
    const cases = [
      [key(0), 'expired'],
      [key(3600, other.privateKey), 'untrusted'],
      [tampered, 'untrusted'],
      [`${payload}`, 'malformed'],
    ] as const;

    for (const [licenseKey, problem] of cases) {
      for (const required of [true, false]) {
        const log = logger();
        const start = vi.fn(() => Promise.resolve(app()));

        await expect(LicenseGate.run(start, requirement(licenseKey, required), log)).rejects.toMatchObject({ problem });
        expect(start).not.toHaveBeenCalled();
        expect(log.fatal).toHaveBeenCalledWith(expect.stringContaining(`License refused (${problem})`));
        expect(log.fatal.mock.calls.join()).not.toContain(licenseKey);
      }
    }
  });

  it('names the licensee of an expired license', async () => {
    const log = logger();

    await expect(LicenseGate.run(() => Promise.resolve(app()), requirement(key(0), true), log)).rejects.toMatchObject({ problem: 'expired' });
    expect(log.fatal).toHaveBeenCalledWith(expect.stringMatching(/^License refused \(expired\): .*, licensed to Acme$/));
  });

  it('starts and keeps running in the grace period with a warning, and closes when it ran out', async () => {
    const scheduler = new VirtualTimeScheduler();
    const log = { ...logger(), warn: vi.fn<(message: string) => void>() };
    const service = app();

    // Ended at 0, two and a half hours of grace
    await LicenseGate.run(() => Promise.resolve(service), { ...requirement(key(0), true, scheduler), grace: hours(2.5) }, log);
    expect(log.warn).toHaveBeenCalledExactlyOnceWith(
      'The license of Acme ended on 1970-01-01T00:00:00.000Z: the service stops on 1970-01-01T02:30:00.000Z',
    );

    scheduler.maxFrames = hours(2);
    scheduler.flush();
    expect(service.close).not.toHaveBeenCalled();
    expect(log.fatal).not.toHaveBeenCalled();

    scheduler.maxFrames = hours(3);
    scheduler.flush();
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(service.close).toHaveBeenCalledOnce();
    expect(log.warn).toHaveBeenCalledOnce();
  });

  it('logs the grace period with a logger that has no warn', async () => {
    const log = logger();

    await LicenseGate.run(() => Promise.resolve(app()), { ...requirement(key(0), true), grace: hours(1) }, log);
    expect(log.log).toHaveBeenCalledWith(expect.stringContaining('The license of Acme ended on'));
  });

  it('closes a running service when its license runs out', async () => {
    const scheduler = new VirtualTimeScheduler();
    const log = logger();
    const service = app();

    // Valid through the first two hourly re-checks
    await LicenseGate.run(() => Promise.resolve(service), requirement(key(hours(2.5) / 1000), true, scheduler), log);
    expect(service.close).not.toHaveBeenCalled();

    scheduler.maxFrames = hours(2);
    scheduler.flush();
    expect(service.close).not.toHaveBeenCalled();

    scheduler.maxFrames = hours(3);
    scheduler.flush();
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(service.close).toHaveBeenCalledOnce();
    expect(log.fatal).toHaveBeenCalledWith(expect.stringContaining('License refused (expired)'));
  });

  it('closes a Nest application when its license runs out', async () => {
    const shutdown = vi.fn();

    @Module({})
    class AppModule implements OnApplicationShutdown {
      onApplicationShutdown() {
        shutdown();
      }
    }

    const scheduler = new VirtualTimeScheduler();

    await LicenseGate.run(
      () => NestFactory.createApplicationContext(AppModule, { logger: false }),
      requirement(key(hours(1.5) / 1000), true, scheduler),
      logger(),
    );
    scheduler.maxFrames = hours(2);
    scheduler.flush();
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(shutdown).toHaveBeenCalledOnce();
  });
});
