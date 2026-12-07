import { base64ToBytes } from '@telperion/js-utils/bytes/base64-to-bytes';
import { base64UrlToBytes } from '@telperion/js-utils/bytes/base64-url-to-bytes';
import { toArrayBuffer } from '@telperion/js-utils/bytes/to-array-buffer';
import { getSubtle } from '@telperion/js-utils/crypto/get-subtle';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { chain } from '@telperion/js-utils/promise/chain';

/**
 * #### JWT Chain
 *
 * Verifies a chain of Ed25519 (`EdDSA`) JWTs offline: the first link is signed by a trusted root key, and every
 * later link by the key the previous link yields. What a link means (which claims are allowed where, which key it
 * hands on) is up to the caller's `step`; the chain only decodes and verifies.
 *
 * Successful verifications are cached per signing key, `kid` and JWT, so folding the same chain again (e.g. on
 * every request) verifies each signature once. Runs wherever {@link getSubtle} finds Web Crypto with Ed25519
 * (current browsers, Node.js 20+, Deno, Bun).
 *
 * * * *
 * Example:
 * ```typescript
 * import { JwtChain } from "@telperion/js-utils/crypto";
 *
 * const jwtChain = new JwtChain();
 *
 * // Each link certifies the key (claim `key`, base64) that signs the next one
 * const last = await jwtChain.fold([rootSigned, intermediateSigned, leaf], { key: ROOT_KEY, kid: 'root' }, (signer, link, { last }) => {
 *   if (!last && typeof link.claims['key'] !== 'string') throw new Error('link does not certify a key');
 *
 *   return { key: String(link.claims['key']), kid: link.claims['sub'] as string | undefined, claims: link.claims };
 * });
 * ```
 * * * *
 */
export class JwtChain {
  /** Signature-verified links, per signing key, `kid` and JWT. Only successes are kept. */
  readonly #verified = new Map<string, Promise<JwtChain.Link>>();

  /**
   * Folds over `jwts` in order, starting from `seed`. Each link must use `EdDSA`, name no `kid` or the signer's
   * `kid` (when the signer has one), and carry a valid signature by the signer's key; then `step` turns the current
   * signer and the verified link into the next state, whose `key` signs the next link.
   *
   * @param jwts The compact JWTs, root-signed link first
   * @param seed The root signer, which signs the first link; the result when `jwts` is empty
   * @param step Turns the signer and its verified link into the next state; may be async
   * @returns The state after the last link
   * @throws (rejects) {@link JwtChain.Error} for a link that fails decoding or verification, or whatever `step` throws
   */
  fold<S extends JwtChain.Signer>(
    jwts: readonly string[],
    seed: S,
    step: (signer: S, link: JwtChain.Link, position: JwtChain.Position) => S | Promise<S>,
  ): Promise<S> {
    return chain(
      jwts.map(
        (jwt, index) => (signer: S) =>
          this.#verify(jwt, signer, index).then((link) => step(signer, link, { index, last: index === jwts.length - 1 })),
      ),
      seed,
    );
  }

  /** Forgets every verified signature. */
  clear(): void {
    this.#verified.clear();
  }

  #verify(jwt: string, signer: JwtChain.Signer, index: number): Promise<JwtChain.Link> {
    const cacheKey = `${signer.key} ${signer.kid ?? ''} ${jwt}`;
    const cached = this.#verified.get(cacheKey);

    if (cached) return cached;

    const pending = JwtChain.#verifyLink(jwt, signer, index).catch((error: unknown) => {
      this.#verified.delete(cacheKey);

      throw error;
    });
    this.#verified.set(cacheKey, pending);

    return pending;
  }

  static readonly #algorithm: Algorithm = { name: 'Ed25519' };

  static async #verifyLink(jwt: string, signer: JwtChain.Signer, index: number): Promise<JwtChain.Link> {
    const link = JwtChain.#decode(jwt, index);

    if (link.header['alg'] !== 'EdDSA') {
      throw new JwtChain.Error('algorithm', index, `unsupported algorithm ${String(link.header['alg'])}`);
    }

    // Checked before the signature, so a token for another key gets a clear error instead of a bad signature.
    const foreignKid = [link.header['kid'], link.claims['kid']].find(
      (kid) => signer.kid !== undefined && kid !== undefined && kid !== signer.kid,
    );

    if (foreignKid !== undefined) {
      throw new JwtChain.Error(
        'unknown-key',
        index,
        `signed with key "${String(foreignKid)}", but the signer's key is "${String(signer.kid)}"`,
      );
    }

    const subtle = JwtChain.#subtle(index);
    const publicKey = await subtle
      .importKey('raw', toArrayBuffer(base64ToBytes(signer.key)), JwtChain.#algorithm, false, ['verify'])
      .catch((error: unknown) => {
        throw new JwtChain.Error('algorithm', index, `cannot import the signer's key: ${describeError(error)}`);
      });
    const [headerB64, payloadB64, signatureB64] = jwt.split('.') as [string, string, string];
    const valid = await subtle.verify(
      JwtChain.#algorithm,
      publicKey,
      toArrayBuffer(base64UrlToBytes(signatureB64)),
      toArrayBuffer(new TextEncoder().encode(`${headerB64}.${payloadB64}`)),
    );

    return valid ? link : Promise.reject(new JwtChain.Error('signature', index, 'signature verification failed'));
  }

  static #decode(jwt: string, index: number): JwtChain.Link {
    const parts = typeof jwt === 'string' ? jwt.split('.') : [];

    if (parts.length !== 3) {
      throw new JwtChain.Error('malformed', index, 'a JWT must have three segments');
    }

    try {
      const [header, claims] = parts
        .slice(0, 2)
        .map((part) => JSON.parse(new TextDecoder().decode(base64UrlToBytes(part))) as unknown);

      if (!JwtChain.#isObject(header) || !JwtChain.#isObject(claims)) throw new TypeError('not an object');

      return { jwt, header, claims };
    } catch {
      throw new JwtChain.Error('malformed', index, 'JWT segments are not JSON objects');
    }
  }

  static #isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  static #subtle(index: number): SubtleCrypto {
    try {
      return getSubtle();
    } catch (error) {
      throw new JwtChain.Error('algorithm', index, describeError(error));
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- types and the error class belong to JwtChain
export namespace JwtChain {
  /** The key that signs the next link, and optionally the `kid` links signed by it must name (or omit). */
  export interface Signer {
    /** Raw 32-byte Ed25519 public key, base64. */
    readonly key: string;
    readonly kid?: string;
  }

  /** A link whose signature was verified. */
  export interface Link {
    readonly jwt: string;
    readonly header: Readonly<Record<string, unknown>>;
    readonly claims: Readonly<Record<string, unknown>>;
  }

  /** Where a link sits in the chain. */
  export interface Position {
    /** 0-based index in the chain. */
    readonly index: number;
    /** Whether this is the chain's last link. */
    readonly last: boolean;
  }

  /**
   * Why a link failed: `malformed` (not three base64url JSON segments), `algorithm` (not `EdDSA`, an unusable key,
   * or no Web Crypto), `unknown-key` (a `kid` other than the signer's), `signature` (the signature does not verify)
   */
  export type ErrorReason = 'malformed' | 'algorithm' | 'unknown-key' | 'signature';

  /** A link that failed decoding or verification. */
  export class Error extends globalThis.Error {
    constructor(
      readonly reason: ErrorReason,
      /** 0-based index of the failing link. */
      readonly index: number,
      message: string,
    ) {
      super(message);
      this.name = 'JwtChainError';
      Object.setPrototypeOf(this, JwtChain.Error.prototype);
    }
  }
}
