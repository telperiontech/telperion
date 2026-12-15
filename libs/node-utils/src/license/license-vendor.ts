import { readFile, writeFile } from 'node:fs/promises';

import { LicenseKey, type LicenseTerms } from './license-key';

/** What {@link LicenseVendor.issue} signs */
export interface LicenseIssue {
  /** Path of the Ed25519 private key, PKCS#8 PEM (see {@link LicenseVendor.writeKeyPair}) */
  privateKeyFile: string;
  /** When the license runs out: an ISO 8601 date or date-time, e.g. `2027-12-31` */
  validUntil: string;
  /** When the license is issued: an ISO 8601 date or date-time; now when left out */
  issuedAt?: string;
  /** Payload fields as `name=value`: the value is a string */
  fields?: readonly string[];
  /** Payload fields as `name=<JSON>`: the value is parsed as JSON, e.g. `seats=25` or `modules=["sso"]` */
  jsonFields?: readonly string[];
}

/**
 * The vendor side of offline license keys, behind `nu license keypair` and `nu license sign`: writes a signing key
 * pair and signs license keys with it. The private key stays in its file; nothing here prints or returns it.
 *
 * ```typescript
 * import { LicenseVendor } from '@telperion/node-utils/license';
 *
 * const publicKey = await LicenseVendor.writeKeyPair('vendor.pem'); // ship it in the app's trustedKeys
 * const key = await LicenseVendor.issue({ privateKeyFile: 'vendor.pem', validUntil: '2027-12-31', fields: ['customer=Acme'] });
 * ```
 */
export class LicenseVendor {
  /** Payload fields set from `validUntil` and `issuedAt`, which `fields` may not name */
  static readonly #TERMS: readonly string[] = ['validUntil', 'issuedAt'] satisfies (keyof LicenseTerms)[];

  /**
   * Generates an Ed25519 key pair and writes its private key (PKCS#8 PEM) to `path` with mode 0600. An existing file
   * is never overwritten.
   *
   * @param path Where the private key is written
   * @returns The public key, raw 32 bytes in base64url: an entry of the app's `trustedKeys`
   */
  static async writeKeyPair(path: string): Promise<string> {
    const { publicKey, privateKey } = LicenseKey.generateKeyPair();

    await writeFile(path, privateKey, { mode: 0o600, flag: 'wx' });

    return publicKey;
  }

  /**
   * Signs a license key with `issuedAt`, `validUntil` (in seconds since the epoch) and the given fields
   *
   * @param issue The private key file, the dates and the fields
   * @returns The license key, `base64url(payload).base64url(signature)`
   * @throws Error when a date or a field cannot be read, or the license would end before it is issued
   */
  static async issue({ privateKeyFile, validUntil, issuedAt, fields = [], jsonFields = [] }: LicenseIssue): Promise<string> {
    const terms = {
      issuedAt: issuedAt === undefined ? Math.floor(Date.now() / 1000) : LicenseVendor.seconds(issuedAt),
      validUntil: LicenseVendor.seconds(validUntil),
    };

    if (terms.validUntil <= terms.issuedAt) {
      throw new Error('The license must run out after it is issued (--until after --issued)');
    }

    return LicenseKey.sign({ ...LicenseVendor.fields(fields, jsonFields), ...terms }, await readFile(privateKeyFile, 'utf8'));
  }

  /**
   * Reads `name=value` pairs into payload fields: the values of `fields` as strings, those of `jsonFields` as JSON
   *
   * @throws Error for a pair without `=` or a name, invalid JSON, or the name `validUntil` or `issuedAt`
   */
  static fields(fields: readonly string[], jsonFields: readonly string[] = []): Record<string, unknown> {
    const asString = (value: string): unknown => value;
    const asJson = (value: string): unknown => JSON.parse(value);

    return Object.fromEntries(
      [...fields.map(pair => [pair, asString] as const), ...jsonFields.map(pair => [pair, asJson] as const)].map(([pair, read]) =>
        LicenseVendor.#field(pair, read),
      ),
    );
  }

  /**
   * Seconds since the epoch of an ISO 8601 date or date-time
   *
   * @throws Error when it is not a date
   */
  static seconds(date: string): number {
    const ms = Date.parse(date);

    if (!Number.isFinite(ms)) {
      throw new Error(`Not an ISO 8601 date: ${date}`);
    }

    return Math.floor(ms / 1000);
  }

  static #field(pair: string, read: (value: string) => unknown): [string, unknown] {
    const at = pair.indexOf('=');
    const name = pair.slice(0, Math.max(at, 0));

    if (!name || LicenseVendor.#TERMS.includes(name)) {
      throw new Error(`A field is name=value, with a name other than ${LicenseVendor.#TERMS.join(' and ')}: ${pair}`);
    }

    try {
      return [name, read(pair.slice(at + 1))];
    } catch (error) {
      throw new Error(`The field ${name} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
