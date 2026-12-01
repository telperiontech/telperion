import { ScryptPasswordHasher } from './scrypt-password-hasher';

const FIXED_PASSWORD = 'correct horse battery staple';
/**
 * `FIXED_PASSWORD` hashed with salt 00…0f by the original implementation this class was moved from.
 * If this stops verifying, the stored format changed and existing passwords would be lost.
 */
const FIXED_VECTOR =
  'scrypt$AAECAwQFBgcICQoLDA0ODw==$11kKyiyYAc8G7rp3KmncMc44YlkdllIqxOa7pq0fMaUtb3NvK4WtqmJiM16xEuVvAU9BejfXS+De92abLFHCng==';

describe('ScryptPasswordHasher', () => {
  const hasher = new ScryptPasswordHasher();

  describe('round trip', () => {
    it.each(['secret', '', 'ünïcödé ✓ 🔐', 'with$dollars$inside'])('should verify what it hashed: %j', async password => {
      expect(await hasher.verify(password, await hasher.hash(password))).toBe(true);
    });

    it('should produce the scrypt format with a 16-byte salt and a 64-byte hash', async () => {
      const [prefix, salt, hash] = (await hasher.hash('secret')).split('$');

      expect(prefix).toBe('scrypt');
      expect(Buffer.from(salt, 'base64')).toHaveLength(16);
      expect(Buffer.from(hash, 'base64')).toHaveLength(64);
    });

    it('should use a fresh salt for every hash', async () => {
      expect(await hasher.hash('secret')).not.toBe(await hasher.hash('secret'));
    });
  });

  describe('fixed vector', () => {
    it('should verify hashes written by the original implementation', async () => {
      expect(await hasher.verify(FIXED_PASSWORD, FIXED_VECTOR)).toBe(true);
    });

    it('should reject a wrong password against them', async () => {
      expect(await hasher.verify('correct horse battery stapler', FIXED_VECTOR)).toBe(false);
    });
  });

  describe('wrong password', () => {
    it('should return false', async () => {
      expect(await hasher.verify('wrong', await hasher.hash('secret'))).toBe(false);
    });
  });

  describe('malformed hashes', () => {
    const [, salt, hash] = FIXED_VECTOR.split('$');

    it.each([
      '',
      'scrypt',
      `scrypt$${salt}`,
      `scrypt$${salt}$`,
      `scrypt$$${hash}`,
      `bcrypt$${salt}$${hash}`,
      `SCRYPT$${salt}$${hash}`,
      `scrypt$${salt}$${hash}$extra`,
      `scrypt$${salt}$!!!`,
      `scrypt$${salt}$====`,
      `scrypt$not base64$${hash}`,
    ])('should return false for %j', async stored => {
      expect(await hasher.verify(FIXED_PASSWORD, stored)).toBe(false);
    });

    it('should return false for a non-string hash', async () => {
      expect(await hasher.verify(FIXED_PASSWORD, undefined as unknown as string)).toBe(false);
    });
  });
});
