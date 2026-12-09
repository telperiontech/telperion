import type { Algorithm, Version } from '@node-rs/argon2';

import type { PhcKdf } from './password-algorithm';
import type { PhcHash } from './phc-string';

/**
 * Argon2 (`argon2id`, `argon2i`, `argon2d`) for PHC hashes, with `@node-rs/argon2` (loaded on first use, so the
 * crypto entry point works without it). Reads `m` (memory in KiB), `t` (passes) and `p` (lanes); a hash without
 * `v=` is version 16, as in the reference implementation.
 */
export class Argon2Kdf implements PhcKdf {
  /** `@node-rs/argon2`'s `Algorithm` numbers (a `const enum`, absent at runtime) */
  static readonly #ALGORITHMS: Readonly<Record<string, number>> = { argon2d: 0, argon2i: 1, argon2id: 2 };
  /** `@node-rs/argon2`'s `Version` numbers by the PHC `v=` value */
  static readonly #VERSIONS: Readonly<Record<number, number>> = { 16: 0, 19: 1 };
  static readonly #PARAMS = ['m', 't', 'p'] as const;

  readonly ids = Object.keys(Argon2Kdf.#ALGORITHMS);

  async derive(password: string, phc: Omit<PhcHash, 'hash'>, length: number): Promise<Buffer> {
    const algorithm = Argon2Kdf.#ALGORITHMS[phc.id];
    const version = Argon2Kdf.#VERSIONS[phc.version ?? 16];
    const [memoryCost, timeCost, parallelism] = Argon2Kdf.#PARAMS.map(name => Number(phc.params[name]));
    const valid = algorithm !== undefined && version !== undefined && [memoryCost, timeCost, parallelism].every(Number.isSafeInteger);
    const { hashRaw } = await import('@node-rs/argon2');

    return valid
      ? hashRaw(password, {
          algorithm: algorithm as Algorithm,
          version: version as Version,
          memoryCost,
          timeCost,
          parallelism,
          salt: phc.salt,
          outputLen: length,
        })
      : Promise.reject(new RangeError(`Unsupported Argon2 hash: ${phc.id} v=${phc.version}`));
  }
}
