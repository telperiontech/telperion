import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LicenseKey, type LicenseTerms } from './license-key';
import { LicenseVendor } from './license-vendor';

describe('LicenseVendor', () => {
  let dir: string;
  const verify = (key: string, publicKey: string) =>
    LicenseKey.verify(key, { trustedKeys: [publicKey], parse: (payload: LicenseTerms & Record<string, unknown>) => payload, now: 0 });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'license-vendor-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  describe('writeKeyPair', () => {
    it('writes the private key as PKCS#8 PEM and returns the public key that verifies its signatures', async () => {
      const path = join(dir, 'vendor.pem');
      const publicKey = await LicenseVendor.writeKeyPair(path);
      const privateKey = await readFile(path, 'utf8');

      expect(privateKey).toMatch(/^-----BEGIN PRIVATE KEY-----/);
      expect(publicKey).not.toContain('PRIVATE');
      expect(Buffer.from(publicKey, 'base64url')).toHaveLength(32);
      expect(verify(LicenseKey.sign({ issuedAt: 0, validUntil: 60 }, privateKey), publicKey).validUntil).toBe(60);
    });

    (process.platform === 'win32' ? it.skip : it)('makes the private key readable by its owner only', async () => {
      const path = join(dir, 'vendor.pem');

      await LicenseVendor.writeKeyPair(path);
      expect((await stat(path)).mode & 0o777).toBe(0o600);
    });

    it('never overwrites an existing file', async () => {
      const path = join(dir, 'vendor.pem');

      await writeFile(path, 'keep me');
      await expect(LicenseVendor.writeKeyPair(path)).rejects.toMatchObject({ code: 'EEXIST' });
      expect(await readFile(path, 'utf8')).toBe('keep me');
    });
  });

  describe('issue', () => {
    it('signs the dates in seconds and the string and JSON fields', async () => {
      const privateKeyFile = join(dir, 'vendor.pem');
      const publicKey = await LicenseVendor.writeKeyPair(privateKeyFile);
      const key = await LicenseVendor.issue({
        privateKeyFile,
        issuedAt: '2026-12-01',
        validUntil: '2027-12-01T12:00:00Z',
        fields: ['customer=Acme Corp', 'note=a=b'],
        jsonFields: ['seats=25', 'modules=["sso","audit"]'],
      });

      expect(verify(key, publicKey)).toEqual({
        customer: 'Acme Corp',
        note: 'a=b',
        seats: 25,
        modules: ['sso', 'audit'],
        issuedAt: Date.UTC(2026, 11, 1) / 1000,
        validUntil: Date.UTC(2027, 11, 1, 12) / 1000,
      });
    });

    it('issues now when no date of issue is given', async () => {
      const privateKeyFile = join(dir, 'vendor.pem');
      const publicKey = await LicenseVendor.writeKeyPair(privateKeyFile);
      const before = Math.floor(Date.now() / 1000);
      const { issuedAt } = verify(await LicenseVendor.issue({ privateKeyFile, validUntil: '2999-01-01' }), publicKey);

      expect(issuedAt).toBeGreaterThanOrEqual(before);
      expect(issuedAt).toBeLessThanOrEqual(Math.ceil(Date.now() / 1000));
    });

    it('refuses a license that runs out before it is issued, and dates it cannot read', async () => {
      const privateKeyFile = join(dir, 'vendor.pem');

      await LicenseVendor.writeKeyPair(privateKeyFile);
      await expect(LicenseVendor.issue({ privateKeyFile, issuedAt: '2027-01-01', validUntil: '2026-01-01' })).rejects.toThrow('run out after');
      await expect(LicenseVendor.issue({ privateKeyFile, validUntil: 'next year' })).rejects.toThrow('Not an ISO 8601 date: next year');
    });
  });

  describe('fields', () => {
    it.each(['customer', '=Acme', 'validUntil=1', 'issuedAt=1'])('refuses the field %j', pair => {
      expect(() => LicenseVendor.fields([pair])).toThrow('A field is name=value');
    });

    it('refuses a JSON field that is not JSON', () => {
      expect(() => LicenseVendor.fields([], ['seats=many'])).toThrow('The field seats is not valid JSON');
    });
  });
});
