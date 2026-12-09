import type { PasswordAlgorithm } from './password-algorithm';

/**
 * bcrypt (`$2a$`, `$2b$`, `$2y$`), verified with `bcryptjs` (loaded on first use, so the crypto entry point works
 * without it). Only verifies: bcrypt hashes are imported, never written.
 */
export class BcryptPasswordAlgorithm implements PasswordAlgorithm {
  static readonly #HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

  matches(hash: string): boolean {
    return BcryptPasswordAlgorithm.#HASH.test(hash);
  }

  async verify(password: string, hash: string): Promise<boolean> {
    const { compare } = await import('bcryptjs');

    return this.matches(hash) && compare(password, hash).catch(() => false);
  }
}
