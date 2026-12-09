import type { LegacyPasswordFormat, PasswordNormalization } from './legacy-password-format';
import { PhcString } from './phc-string';

/**
 * The legacy format `scrypt$<N>$<r>$<p>$<salt>$<hash>`, salt and hash in base64url, of passwords normalized with NFKC
 * before hashing (the format of Çevik's identity provider). Translates to `$scrypt$ln=<log2 N>,r=<r>,p=<p>$<salt>$<hash>`.
 *
 * ```typescript
 * import { PhcPasswordHasher, ScryptParamsPasswordFormat } from '@telperion/node-utils/crypto';
 *
 * const hasher = new PhcPasswordHasher({ legacy: [new ScryptParamsPasswordFormat()] });
 * ```
 */
export class ScryptParamsPasswordFormat implements LegacyPasswordFormat {
  static readonly #HASH = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/;

  readonly name = 'scrypt-params';

  /**
   * @param normalization The normalization passwords had before hashing (default `NFKC`)
   */
  constructor(readonly normalization: PasswordNormalization = 'NFKC') {}

  matches(stored: string): boolean {
    const [, n] = ScryptParamsPasswordFormat.#HASH.exec(stored) ?? [];

    return n !== undefined && Number.isInteger(Math.log2(Number(n)));
  }

  toStandard(stored: string): string {
    const [, n, r, p, salt, hash] = ScryptParamsPasswordFormat.#HASH.exec(stored) ?? [];

    return PhcString.format({
      id: 'scrypt',
      params: { ln: String(Math.log2(Number(n))), r: String(r), p: String(p) },
      salt: Buffer.from(salt ?? '', 'base64url'),
      hash: Buffer.from(hash ?? '', 'base64url'),
    });
  }
}
