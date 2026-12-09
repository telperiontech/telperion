import { PhcPasswordHasher } from './phc-password-hasher';
import { PhcString } from './phc-string';
import { ScryptParamsPasswordFormat } from './scrypt-params-password-format';
import { ScryptPasswordHasher } from './scrypt-password-hasher';

const PASSWORD = 'correct horse battery staple';
const WRONG = 'correct horse battery stapler';
/** `PASSWORD` hashed by other implementations: argon2-cffi, passlib and pyca/bcrypt. */
const VECTORS = {
  argon2id: '$argon2id$v=19$m=1024,t=2,p=1$Ww/2i/uMpxfQge+gYmXTHA$ZILl7UPf+2mqayJ35RKrw87+yDLmrxis3qgKsng2kbk',
  argon2i: '$argon2i$v=19$m=1024,t=2,p=1$vg39h/tNneW58hlw6z3Xsw$qRUdfgTJK0AQ+2bx4OIzRiLq1zPBE7eFvVi9dmLnECA',
  scrypt: '$scrypt$ln=10,r=8,p=1$0NqbM4Zwbq2VklIqpVRKyQ$6mSTcpcChSQNSH8COAih0kcArnSUhseUzAI13SOpC+g',
  bcrypt: '$2b$04$upfmFt9QCFXSC/Jhw.DhB.w8uKHoOdtbjTaNAN281p4HGdzFJpFmq',
};
/** `PASSWORD` hashed by Çevik's identity provider (`scrypt$N$r$p$salt$hash`, N = 1024, salt 00…0f). */
const SCRYPT_PARAMS =
  'scrypt$1024$8$1$AAECAwQFBgcICQoLDA0ODw$mp90zEQd5XGhjEv4WArVH4Z0XRSzkGWtJK2S_AXJlRW-QA9Mynm-TifxZs9Px8KsvJdSEDFaABJ8g6bwc1cgCw';
/** `'ﬁnancé'` (with the `ﬁ` ligature) hashed the same way: NFKC makes it `'financé'`. */
const SCRYPT_PARAMS_NFKC =
  'scrypt$1024$8$1$AAECAwQFBgcICQoLDA0ODw$LMupFEk6RdRsF9ERmSxurejoFiDAOpoNoxZP36IMGDtTCVMm8pKFu_RiMlwTbDBH3V-9xQaB5AOPLYhOqj8n-Q';
/** `PASSWORD` hashed by {@link ScryptPasswordHasher} (salt 00…0f). */
const SCRYPT_BASIC =
  'scrypt$AAECAwQFBgcICQoLDA0ODw==$11kKyiyYAc8G7rp3KmncMc44YlkdllIqxOa7pq0fMaUtb3NvK4WtqmJiM16xEuVvAU9BejfXS+De92abLFHCng==';

describe('PhcPasswordHasher', () => {
  /** A cheap cost, so the tests run fast */
  const argon2 = { memoryCost: 1024, timeCost: 1, parallelism: 1 };
  const hasher = new PhcPasswordHasher({ argon2, legacy: [new ScryptParamsPasswordFormat(), ScryptPasswordHasher.format] });

  describe('hash', () => {
    it.each(['secret', '', 'ünïcödé ✓ 🔐', 'with$dollars$inside'])('should verify what it hashed: %j', async password => {
      expect(await hasher.verify(password, await hasher.hash(password))).toBe(true);
    });

    it('should write Argon2id PHC strings with the cost, a 16-byte salt and a 32-byte hash', async () => {
      const stored = await hasher.hash('secret');
      const phc = PhcString.parse(stored);

      expect(stored).toMatch(/^\$argon2id\$v=19\$m=1024,t=1,p=1\$[A-Za-z0-9+/]+\$[A-Za-z0-9+/]+$/);
      expect(phc?.salt).toHaveLength(16);
      expect(phc?.hash).toHaveLength(32);
    });

    it('should default to 64 MiB, 3 passes and 4 lanes', async () => {
      expect(await new PhcPasswordHasher().hash('secret')).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
    });

    it('should use a fresh salt for every hash', async () => {
      expect(await hasher.hash('secret')).not.toBe(await hasher.hash('secret'));
    });

    it('should normalize passwords with NFKC by default', async () => {
      expect(hasher.normalization).toBe('NFKC');
      expect(await hasher.verify('financé', await hasher.hash('ﬁnancé'))).toBe(true);
    });

    it('should hash as typed without normalization', async () => {
      const plain = new PhcPasswordHasher({ argon2, normalization: 'none' });

      expect(await plain.verify('financé', await plain.hash('ﬁnancé'))).toBe(false);
      expect(await plain.verify('ﬁnancé', await plain.hash('ﬁnancé'))).toBe(true);
    });
  });

  describe('verify', () => {
    it.each(Object.entries(VECTORS))('should verify %s hashes of other implementations', async (_, stored) => {
      expect(await hasher.verify(PASSWORD, stored)).toBe(true);
      expect(await hasher.verify(WRONG, stored)).toBe(false);
    });

    it('should verify $2a$ and $2y$ bcrypt hashes', async () => {
      expect(await hasher.verify(PASSWORD, VECTORS.bcrypt.replace('$2b$', '$2a$'))).toBe(true);
      expect(await hasher.verify(PASSWORD, VECTORS.bcrypt.replace('$2b$', '$2y$'))).toBe(true);
    });

    it('should verify the legacy formats it is given', async () => {
      expect(await hasher.verify(PASSWORD, SCRYPT_PARAMS)).toBe(true);
      expect(await hasher.verify(WRONG, SCRYPT_PARAMS)).toBe(false);
      expect(await hasher.verify(PASSWORD, SCRYPT_BASIC)).toBe(true);
      expect(await hasher.verify(WRONG, SCRYPT_BASIC)).toBe(false);
    });

    it('should normalize passwords the way the legacy format did', async () => {
      expect(await hasher.verify('financé', SCRYPT_PARAMS_NFKC)).toBe(true);
      expect(await hasher.verify('ﬁnancé', SCRYPT_PARAMS_NFKC)).toBe(true);
    });

    it('should not read legacy formats it is not given', async () => {
      expect(await new PhcPasswordHasher({ argon2 }).verify(PASSWORD, SCRYPT_PARAMS)).toBe(false);
    });

    it.each([
      ['empty', ''],
      ['unknown algorithm', '$md5$c2FsdA$aGFzaA'],
      ['tampered hash', VECTORS.argon2id.slice(0, -4) + 'AAAA'],
      ['unsupported Argon2 version', VECTORS.argon2id.replace('v=19', 'v=18')],
      ['bad scrypt cost', VECTORS.scrypt.replace('ln=10', 'ln=x')],
      ['truncated bcrypt', VECTORS.bcrypt.slice(0, -1)],
      ['not a string', null as unknown as string],
    ])('should answer false for %s', async (_, stored) => {
      expect(await hasher.verify(PASSWORD, stored)).toBe(false);
    });
  });

  describe('needsRehash', () => {
    it('should keep Argon2id hashes with the current cost', async () => {
      expect(hasher.needsRehash(await hasher.hash('secret'))).toBe(false);
    });

    it('should replace everything else', async () => {
      const stronger = new PhcPasswordHasher({ argon2: { ...argon2, memoryCost: 2048 } });

      expect(stronger.needsRehash(await hasher.hash('secret'))).toBe(true);
      expect([...Object.values(VECTORS), SCRYPT_PARAMS, SCRYPT_BASIC, ''].map(stored => hasher.needsRehash(stored))).toEqual(
        Array(7).fill(true),
      );
    });
  });

  describe('verifyAndRehash', () => {
    it('should hand out a new hash for a matching legacy hash', async () => {
      const { valid, rehashed } = await hasher.verifyAndRehash(PASSWORD, SCRYPT_PARAMS);

      expect(valid).toBe(true);
      expect(hasher.needsRehash(rehashed ?? '')).toBe(false);
      expect(await hasher.verify(PASSWORD, rehashed ?? '')).toBe(true);
    });

    it('should not rehash current hashes or wrong passwords', async () => {
      expect(await hasher.verifyAndRehash(PASSWORD, await hasher.hash(PASSWORD))).toEqual({ valid: true, rehashed: null });
      expect(await hasher.verifyAndRehash(WRONG, SCRYPT_PARAMS)).toEqual({ valid: false, rehashed: null });
    });
  });

  describe('export', () => {
    it('should give standard hashes as they are', () => {
      expect(hasher.export(VECTORS.bcrypt)).toEqual({ hash: VECTORS.bcrypt, format: 'standard', normalization: 'NFKC' });
    });

    it('should translate legacy hashes to PHC strings another implementation verifies', async () => {
      const exported = hasher.export(SCRYPT_PARAMS);
      const standardOnly = new PhcPasswordHasher({ argon2 });

      expect(exported).toEqual({ hash: expect.stringMatching(/^\$scrypt\$ln=10,r=8,p=1\$AAECAwQFBgcICQoLDA0ODw\$/), format: 'scrypt-params', normalization: 'NFKC' });
      expect(await standardOnly.verify(PASSWORD, exported?.hash ?? '')).toBe(true);
      expect(hasher.export(SCRYPT_BASIC)).toMatchObject({ hash: expect.stringMatching(/^\$scrypt\$ln=14,r=8,p=1\$/), normalization: 'none' });
      expect(await standardOnly.verify(PASSWORD, hasher.export(SCRYPT_BASIC)?.hash ?? '')).toBe(true);
    });

    it('should answer undefined for hashes in no format it reads', () => {
      expect(hasher.export('plain-text')).toBeUndefined();
    });
  });
});
