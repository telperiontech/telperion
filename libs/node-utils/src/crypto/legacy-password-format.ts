/**
 * How a password is normalized before it is hashed: a Unicode normalization form, or `none` (hashed as typed)
 *
 * Systems that verify an exported hash must apply the same normalization, so it travels with every export.
 */
export type PasswordNormalization = 'NFC' | 'NFD' | 'NFKC' | 'NFKD' | 'none';

/**
 * A legacy password hash format a {@link PhcPasswordHasher} reads: hashes an application wrote in its own format
 * before, which are the same algorithm as a standard hash in another notation. The format translates them to the
 * standard notation (a PHC string or a bcrypt hash), which is then verified and exported.
 *
 * ```typescript
 * const myFormat: LegacyPasswordFormat = {
 *   name: 'my-scrypt',
 *   normalization: 'none',
 *   matches: stored => stored.startsWith('my-scrypt:'),
 *   toStandard: stored => convert(stored), // e.g. '$scrypt$ln=14,r=8,p=1$<salt>$<hash>'
 * };
 * ```
 */
export interface LegacyPasswordFormat {
  /** A name for the format, reported by {@link PhcPasswordHasher.export} */
  readonly name: string;
  /** The normalization the application applied to passwords before hashing them in this format */
  readonly normalization: PasswordNormalization;
  /** Whether a stored hash is in this format */
  matches(stored: string): boolean;
  /** The same hash as a PHC string (or a bcrypt hash); only called for hashes it {@link matches} */
  toStandard(stored: string): string;
}
