import { scrypt, type ScryptOptions } from 'node:crypto';
import { promisify } from 'node:util';

import type { PhcKdf } from './password-algorithm';
import type { PhcHash } from './phc-string';

/**
 * scrypt for PHC hashes, with Node's built-in scrypt: `$scrypt$ln=<log2 N>,r=<r>,p=<p>$<salt>$<hash>`, the form
 * passlib and other libraries write.
 */
export class ScryptKdf implements PhcKdf {
  static readonly #scrypt = promisify(scrypt) as (password: string, salt: Buffer, keyLength: number, options: ScryptOptions) => Promise<Buffer>;
  static readonly #PARAMS = ['ln', 'r', 'p'] as const;

  readonly ids = ['scrypt'];

  derive(password: string, phc: Omit<PhcHash, 'hash'>, length: number): Promise<Buffer> {
    const [ln, r, p] = ScryptKdf.#PARAMS.map(name => Number(phc.params[name]));
    const N = 2 ** ln;

    return [ln, r, p].every(Number.isSafeInteger)
      ? ScryptKdf.#scrypt(password, phc.salt, length, { N, r, p, maxmem: 256 * N * r })
      : Promise.reject(new RangeError(`Unsupported scrypt parameters: ${JSON.stringify(phc.params)}`));
  }
}
