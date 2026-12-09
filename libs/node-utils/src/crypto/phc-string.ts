/**
 * A hash in the PHC string format, split into its parts
 *
 * `$<id>[$v=<version>][$<name>=<value>(,<name>=<value>)*]$<salt>$<hash>`, e.g.
 * `$argon2id$v=19$m=65536,t=3,p=4$<salt>$<hash>`, salt and hash in base64 without padding.
 */
export interface PhcHash {
  /** The algorithm, e.g. `argon2id` or `scrypt` */
  id: string;
  /** The algorithm version (`v=`), `undefined` when the string has none */
  version?: number;
  /** The parameters as written, e.g. `{ m: '65536', t: '3', p: '4' }` */
  params: Readonly<Record<string, string>>;
  salt: Buffer;
  hash: Buffer;
}

/**
 * Reads and writes hashes in the PHC string format
 * ([specification](https://github.com/P-H-C/phc-string-format/blob/master/phc-sf-spec.md)), the portable format of
 * Argon2, scrypt and other password hashes: the algorithm, its version and parameters, the salt and the hash in one
 * string that other systems can verify.
 *
 * ```typescript
 * import { PhcString } from '@telperion/node-utils/crypto';
 *
 * const phc = PhcString.parse('$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$aGFzaA');
 * // { id: 'argon2id', version: 19, params: { m: '65536', t: '3', p: '4' }, salt: <Buffer>, hash: <Buffer> }
 *
 * PhcString.format(phc); // the same string
 * ```
 */
export class PhcString {
  static readonly #ID = /^[a-z0-9-]{1,32}$/;
  static readonly #PARAM = /^[a-z0-9-]{1,32}=[A-Za-z0-9/+.-]+$/;
  static readonly #VERSION = /^v=(\d+)$/;
  static readonly #B64 = /^[A-Za-z0-9+/]+$/;

  /**
   * Splits a PHC string into its parts
   *
   * Only strings with both a salt and a hash are read: a password hash without them is of no use.
   *
   * @param text The PHC string
   * @returns The parts, `undefined` when the text is not a PHC string with a salt and a hash
   */
  static parse(text: string): PhcHash | undefined {
    const [empty, id = '', ...rest] = typeof text === 'string' ? text.split('$') : [];
    const version = PhcString.#VERSION.exec(rest[0] ?? '');
    const afterVersion = version ? rest.slice(1) : rest;
    const [params, encoded] = afterVersion.length === 3 ? [afterVersion[0] ?? '', afterVersion.slice(1)] : ['', afterVersion];
    const pairs = params ? params.split(',') : [];
    const valid =
      empty === '' &&
      PhcString.#ID.test(id) &&
      encoded.length === 2 &&
      encoded.every(part => PhcString.#B64.test(part)) &&
      pairs.every(pair => PhcString.#PARAM.test(pair));
    const [salt, hash] = encoded.map(part => Buffer.from(part, 'base64'));

    return valid && salt && hash
      ? {
          id,
          ...(version ? { version: Number(version[1]) } : {}),
          params: Object.fromEntries(pairs.map(pair => pair.split('=') as [string, string])),
          salt,
          hash,
        }
      : undefined;
  }

  /**
   * Writes a hash as a PHC string, salt and hash in base64 without padding
   *
   * @param phc The parts
   * @returns `$<id>[$v=<version>][$<params>]$<salt>$<hash>`
   */
  static format(phc: PhcHash): string {
    const params = Object.entries(phc.params).map(([name, value]) => `${name}=${value}`);

    return [
      '',
      phc.id,
      ...(phc.version === undefined ? [] : [`v=${phc.version}`]),
      ...(params.length ? [params.join(',')] : []),
      PhcString.encode(phc.salt),
      PhcString.encode(phc.hash),
    ].join('$');
  }

  /**
   * Encodes bytes the way PHC strings carry them: base64 without padding
   *
   * @param bytes The bytes
   * @returns The base64 text without trailing `=`
   */
  static encode(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64').replace(/=+$/, '');
  }
}
