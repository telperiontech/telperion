import { timingSafeEqual } from 'node:crypto';

import { type PhcHash, PhcString } from './phc-string';

/** Verifies passwords against the standard hashes of one algorithm (a PHC string or a bcrypt hash) */
export interface PasswordAlgorithm {
  /** Whether the hash is one of this algorithm's */
  matches(hash: string): boolean;
  /** Whether the (normalized) password matches the hash; `false` for a hash it can't read */
  verify(password: string, hash: string): Promise<boolean>;
}

/** A key derivation function of PHC hashes: derives a key from a password, a salt and the PHC parameters */
export interface PhcKdf {
  /** The PHC ids it derives keys for, e.g. `['argon2id']` */
  readonly ids: readonly string[];
  /** Derives a key of `length` bytes; rejects for parameters it doesn't support */
  derive(password: string, phc: Omit<PhcHash, 'hash'>, length: number): Promise<Buffer>;
}

/** Verifies PHC hashes with their key derivation function: the derived key must equal the stored hash, compared in constant time */
export class PhcPasswordAlgorithm implements PasswordAlgorithm {
  constructor(private readonly kdf: PhcKdf) {}

  matches(hash: string): boolean {
    return this.kdf.ids.includes(PhcString.parse(hash)?.id ?? '');
  }

  verify(password: string, hash: string): Promise<boolean> {
    const phc = PhcString.parse(hash);

    return phc && this.kdf.ids.includes(phc.id)
      ? this.kdf.derive(password, phc, phc.hash.length).then(
          derived => derived.length === phc.hash.length && timingSafeEqual(derived, phc.hash),
          () => false,
        )
      : Promise.resolve(false);
  }
}
