import { randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { Argon2Kdf } from './argon2-kdf';
import { BcryptPasswordAlgorithm } from './bcrypt-password-algorithm';
import type { LegacyPasswordFormat, PasswordNormalization } from './legacy-password-format';
import { type PasswordAlgorithm, PhcPasswordAlgorithm } from './password-algorithm';
import { PhcString } from './phc-string';
import { ScryptKdf } from './scrypt-kdf';

/** Argon2id cost of new hashes */
export interface Argon2Params {
  /** Memory in KiB (`m`), default 65536 (64 MiB) */
  memoryCost: number;
  /** Passes over the memory (`t`), default 3 */
  timeCost: number;
  /** Lanes (`p`), default 4 */
  parallelism: number;
}

/** Options of a {@link PhcPasswordHasher} */
export interface PhcPasswordHasherOptions {
  /** Argon2id cost of new hashes; defaults to the second recommendation of RFC 9106 (64 MiB, 3 passes, 4 lanes) */
  argon2?: Partial<Argon2Params>;
  /** The normalization of passwords in new hashes and in standard hashes (Argon2, scrypt, bcrypt), default `NFKC` */
  normalization?: PasswordNormalization;
  /** Legacy formats to read besides the standard ones, e.g. {@link ScryptParamsPasswordFormat} */
  legacy?: readonly LegacyPasswordFormat[];
}

/** A stored hash in a standard notation, for moving accounts to another system */
export interface PasswordHashExport {
  /** The hash as a PHC string (`$argon2id$…`, `$scrypt$…`) or a bcrypt hash (`$2b$…`) */
  hash: string;
  /** The format it was stored in: `standard`, or the name of a {@link LegacyPasswordFormat} */
  format: string;
  /** The normalization the password needs before it is checked against `hash` */
  normalization: PasswordNormalization;
}

/** The result of {@link PhcPasswordHasher.verifyAndRehash} */
export interface PasswordCheck {
  /** Whether the password matches */
  valid: boolean;
  /** A new hash to store in place of the old one, when the password matches and the old hash is not current */
  rehashed: string | null;
}

/**
 * Hashes passwords with Argon2id as PHC strings and verifies the standard hashes other systems export
 *
 * - New hashes: `$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>` (16-byte salt, 32-byte hash, base64 without padding),
 *   portable to any Argon2 library.
 * - Verifies PHC Argon2 (`argon2id`, `argon2i`, `argon2d`), PHC scrypt (`$scrypt$ln=…,r=…,p=…$…`) and bcrypt
 *   (`$2a$`, `$2b$`, `$2y$`), plus the {@link LegacyPasswordFormat legacy formats} it is given.
 * - {@link PhcPasswordHasher.needsRehash} tells which stored hashes to replace at the next sign-in: everything that is
 *   not Argon2id with the current cost.
 * - {@link PhcPasswordHasher.export} gives any stored hash in a standard notation, with the password normalization
 *   it needs.
 *
 * Argon2 runs on `@node-rs/argon2` and bcrypt on `bcryptjs`, both optional peer dependencies loaded on first use.
 *
 * ```typescript
 * import { PhcPasswordHasher, ScryptParamsPasswordFormat } from '@telperion/node-utils/crypto';
 *
 * const hasher = new PhcPasswordHasher({ legacy: [new ScryptParamsPasswordFormat()] });
 *
 * const stored = await hasher.hash(password);
 * const { valid, rehashed } = await hasher.verifyAndRehash(presented, stored); // store `rehashed` when set
 * ```
 */
export class PhcPasswordHasher {
  static readonly #DEFAULT_ARGON2: Argon2Params = { memoryCost: 65536, timeCost: 3, parallelism: 4 };
  static readonly #ARGON2_VERSION = 19;
  static readonly #SALT_LENGTH = 16;
  static readonly #HASH_LENGTH = 32;
  static readonly #argon2 = new Argon2Kdf();
  static readonly #NORMALIZE: Readonly<Record<PasswordNormalization, (password: string) => string>> = {
    NFC: password => password.normalize('NFC'),
    NFD: password => password.normalize('NFD'),
    NFKC: password => password.normalize('NFKC'),
    NFKD: password => password.normalize('NFKD'),
    none: password => password,
  };
  static readonly #ALGORITHMS: readonly PasswordAlgorithm[] = [
    new PhcPasswordAlgorithm(PhcPasswordHasher.#argon2),
    new PhcPasswordAlgorithm(new ScryptKdf()),
    new BcryptPasswordAlgorithm(),
  ];

  /** The normalization of passwords in new hashes */
  readonly normalization: PasswordNormalization;
  readonly #argon2Params: Argon2Params;
  /** Every format it reads, the standard one first: each translates its hashes to a standard hash */
  readonly #formats: readonly LegacyPasswordFormat[];

  constructor(options: PhcPasswordHasherOptions = {}) {
    this.normalization = options.normalization ?? 'NFKC';
    this.#argon2Params = { ...PhcPasswordHasher.#DEFAULT_ARGON2, ...options.argon2 };
    this.#formats = [
      {
        name: 'standard',
        normalization: this.normalization,
        matches: stored => PhcPasswordHasher.#ALGORITHMS.some(algorithm => algorithm.matches(stored)),
        toStandard: stored => stored,
      },
      ...(options.legacy ?? []),
    ];
  }

  /**
   * Hashes a password with Argon2id and a fresh random salt
   *
   * @param password The password
   * @returns The PHC string
   */
  async hash(password: string): Promise<string> {
    const phc = {
      id: 'argon2id',
      version: PhcPasswordHasher.#ARGON2_VERSION,
      params: this.#currentParams(),
      salt: randomBytes(PhcPasswordHasher.#SALT_LENGTH),
    };
    const hash = await PhcPasswordHasher.#argon2.derive(
      PhcPasswordHasher.normalize(password, this.normalization),
      phc,
      PhcPasswordHasher.#HASH_LENGTH,
    );

    return PhcString.format({ ...phc, hash });
  }

  /**
   * Checks a password against a stored hash in any format it reads, in constant time
   *
   * @param password The presented password
   * @param stored The stored hash
   * @returns Whether the password matches; `false` for a hash in no format it reads
   */
  verify(password: string, stored: string): Promise<boolean> {
    const format = this.#formatOf(stored);
    const hash = format?.toStandard(stored) ?? '';
    const algorithm = PhcPasswordHasher.#ALGORITHMS.find(candidate => candidate.matches(hash));

    return format && algorithm ? algorithm.verify(PhcPasswordHasher.normalize(password, format.normalization), hash) : Promise.resolve(false);
  }

  /**
   * Whether a stored hash should be replaced by a new one: `true` for everything but Argon2id (version 19) with the
   * current cost
   *
   * @param stored The stored hash
   */
  needsRehash(stored: string): boolean {
    const phc = PhcString.parse(stored);

    return !(
      phc?.id === 'argon2id' &&
      phc.version === PhcPasswordHasher.#ARGON2_VERSION &&
      phc.hash.length === PhcPasswordHasher.#HASH_LENGTH &&
      isDeepStrictEqual(phc.params, this.#currentParams())
    );
  }

  /**
   * Verifies a password and, when it matches a hash that {@link needsRehash}, hashes it anew, e.g. at sign-in, to move
   * stored hashes to the current algorithm and cost
   *
   * @param password The presented password
   * @param stored The stored hash
   */
  async verifyAndRehash(password: string, stored: string): Promise<PasswordCheck> {
    const valid = await this.verify(password, stored);
    const rehashed = valid && this.needsRehash(stored) ? await this.hash(password) : null;

    return { valid, rehashed };
  }

  /**
   * A stored hash in a standard notation, e.g. to export accounts: legacy formats become their PHC equivalent
   *
   * @param stored The stored hash
   * @returns The standard hash with its format and normalization, `undefined` for a hash in no format it reads
   */
  export(stored: string): PasswordHashExport | undefined {
    const format = this.#formatOf(stored);

    return format && { hash: format.toStandard(stored), format: format.name, normalization: format.normalization };
  }

  /**
   * Applies a password normalization
   *
   * @param password The password
   * @param normalization The normalization
   */
  static normalize(password: string, normalization: PasswordNormalization): string {
    return PhcPasswordHasher.#NORMALIZE[normalization](password);
  }

  #formatOf(stored: string): LegacyPasswordFormat | undefined {
    return typeof stored === 'string' ? this.#formats.find(format => format.matches(stored)) : undefined;
  }

  #currentParams(): Record<string, string> {
    const { memoryCost, timeCost, parallelism } = this.#argon2Params;

    return { m: String(memoryCost), t: String(timeCost), p: String(parallelism) };
  }
}
