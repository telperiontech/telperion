import { generateKeyPairSync } from 'node:crypto';

import { AesGcmCipher } from '@telperion/node-utils/crypto';
import { MemoryRepository } from '@telperion/node-utils/testing/typeorm';
import { NEVER } from 'rxjs';

import type { SigningKeyRecord } from '../signing-key.entity';
import { type PemKey, SigningKeys } from '../signing-keys';

/**
 * #### Test Signing Keys
 *
 * {@link SigningKeys} for unit tests: one instance over an in-memory table, started like at bootstrap.
 *
 * * * *
 * Example:
 * ```typescript
 * import { TestSigningKeys } from '@telperion/nest-pack/signing-keys/testing';
 *
 * const keys = await TestSigningKeys.start();
 * const { kid, privateKey } = await keys.signer();
 * // …
 * keys.onApplicationShutdown();
 * ```
 */
export class TestSigningKeys {
  /**
   * A new RSA key in PEM form, e.g. to sign tokens a service did not issue
   *
   * @param kid The key's id
   */
  static pem(kid = 'k1'): PemKey {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

    return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), kid };
  }

  /**
   * Started keys of service `name` whose first key is `key` (a new one by default), rotated monthly and kept an hour.
   * Call `onApplicationShutdown()` when done (it stops the reload timer).
   *
   * @param key The first key
   * @param name The service's name
   */
  static async start(key: PemKey = TestSigningKeys.pem(), name = 'test'): Promise<SigningKeys> {
    const keys = new SigningKeys(new MemoryRepository<SigningKeyRecord>({ primaryKey: 'kid' }).asRepository(), {
      name,
      policy: { rotationMs: 30 * 86_400_000, retentionMs: 3_600_000 },
      cipher: new AesGcmCipher(AesGcmCipher.generateKey()),
      legacyKey: key,
      changes: NEVER,
      announce: async () => undefined,
    });

    await keys.onApplicationBootstrap();

    return keys;
  }
}
