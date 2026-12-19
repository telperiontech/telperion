import { hours } from '@telperion/js-utils/time/hours';
import { minutes } from '@telperion/js-utils/time/minutes';
import { decodeJwt, decodeProtectedHeader, exportPKCS8, generateKeyPair, jwtVerify } from 'jose';
import { firstValueFrom, VirtualAction, VirtualTimeScheduler } from 'rxjs';

import { ClientSecretJwt, type ClientSecretJwtOptions } from './client-secret-jwt';

describe('ClientSecretJwt', () => {
  let publicKey: CryptoKey;
  let pem: string;
  const options = (overrides: Partial<ClientSecretJwtOptions> = {}): ClientSecretJwtOptions => ({
    issuer: 'TEAM123456',
    subject: 'com.example.web',
    audience: 'https://id.example.com',
    keyId: 'KEY1234567',
    privateKey: pem,
    ...overrides,
  });
  /** Runs everything the scheduler has due up to `time` (milliseconds) */
  const advanceTo = (scheduler: VirtualTimeScheduler, time: number): void => {
    scheduler.maxFrames = time;
    scheduler.flush();
  };

  beforeAll(async () => {
    const keys = await generateKeyPair('ES256', { extractable: true });

    publicKey = keys.publicKey;
    pem = await exportPKCS8(keys.privateKey);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('sign', () => {
    it('should sign iss, sub, aud, iat and exp with ES256 and the key id', async () => {
      const now = Date.UTC(2026, 11, 20);
      const secret = await ClientSecretJwt.sign(options(), now);
      const { payload } = await jwtVerify(secret, publicKey, { currentDate: new Date(now) });

      expect(decodeProtectedHeader(secret)).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
      expect(payload).toEqual({
        iss: 'TEAM123456',
        sub: 'com.example.web',
        aud: 'https://id.example.com',
        iat: now / 1000,
        exp: (now + ClientSecretJwt.LIFETIME) / 1000,
      });
    });

    it('should take the lifetime', async () => {
      const secret = await ClientSecretJwt.sign(options({ lifetime: minutes(5) }), 0);

      expect(decodeJwt(secret).exp).toBe(300);
    });

    it('should read the key with escaped line breaks or base64-encoded', async () => {
      const forms = [pem.replaceAll('\n', '\\n'), Buffer.from(pem).toString('base64'), `\n${pem}\n`];
      const secrets = await Promise.all(forms.map(privateKey => ClientSecretJwt.sign(options({ privateKey }))));
      const verified = await Promise.all(secrets.map(secret => jwtVerify(secret, publicKey)));

      expect(verified.map(({ payload }) => payload.iss)).toEqual(forms.map(() => 'TEAM123456'));
    });

    it('should refuse a key that is no PKCS #8 PEM', async () => {
      await expect(ClientSecretJwt.sign(options({ privateKey: 'not a key' }))).rejects.toThrow();
    });
  });

  describe('renewed', () => {
    it('should reuse the secret until it is due for renewal, then sign a new one', async () => {
      const scheduler = new VirtualTimeScheduler(VirtualAction, 0);
      const secrets = ClientSecretJwt.renewed(options({ scheduler }));
      const first = await firstValueFrom(secrets);

      advanceTo(scheduler, hours(12) - 1);
      expect(await firstValueFrom(secrets)).toBe(first);

      advanceTo(scheduler, hours(12));

      const second = await firstValueFrom(secrets);

      expect(second).not.toBe(first);
      expect(decodeJwt(first)).toMatchObject({ iat: 0, exp: 24 * 60 * 60 });
      expect(decodeJwt(second)).toMatchObject({ iat: 12 * 60 * 60, exp: 36 * 60 * 60 });
    });

    it('should renew at lifetime minus renewBefore', async () => {
      const scheduler = new VirtualTimeScheduler(VirtualAction, 0);
      const secrets = ClientSecretJwt.renewed(options({ scheduler, lifetime: hours(1), renewBefore: minutes(10) }));
      const first = await firstValueFrom(secrets);

      advanceTo(scheduler, minutes(50));

      expect(decodeJwt(await firstValueFrom(secrets)).iat).toBe(50 * 60);
      expect(decodeJwt(first).exp).toBe(60 * 60);
    });

    it('should sign once for subscribers that come together', async () => {
      const sign = jest.spyOn(ClientSecretJwt, 'sign');
      const secrets = ClientSecretJwt.renewed(options({ scheduler: new VirtualTimeScheduler(VirtualAction, 0) }));
      const [a, b] = await Promise.all([firstValueFrom(secrets), firstValueFrom(secrets)]);

      expect(a).toBe(b);
      expect(sign).toHaveBeenCalledTimes(1);
    });

    it('should fail the attempt of a key that cannot sign, and try again on the next subscription', async () => {
      const sign = jest.spyOn(ClientSecretJwt, 'sign');
      const secrets = ClientSecretJwt.renewed(options({ privateKey: 'not a key', scheduler: new VirtualTimeScheduler(VirtualAction, 0) }));

      await expect(firstValueFrom(secrets)).rejects.toThrow();
      await expect(firstValueFrom(secrets)).rejects.toThrow();
      expect(sign).toHaveBeenCalledTimes(2);
    });

    it('should refuse a renewal that is not within the lifetime', () => {
      expect(() => ClientSecretJwt.renewed(options({ lifetime: hours(1), renewBefore: hours(1) }))).toThrow(RangeError);
      expect(() => ClientSecretJwt.renewed(options({ renewBefore: 0 }))).toThrow(RangeError);
    });
  });
});
