import { bytesToBase64Url } from '@telperion/js-utils/bytes/bytes-to-base64-url';

/**
 * #### Random Token
 *
 * An unguessable token from cryptographically secure random bytes, as base64url without padding: a PKCE code verifier,
 * an OAuth `state`, an idempotency key.
 *
 * The default of 32 bytes gives 256 bits (43 characters); 16 bytes (128 bits, 22 characters) is the usual minimum. It
 * needs `crypto.getRandomValues` only, which browsers have on plain-HTTP pages too, and Node.js 19+, Deno, Bun and
 * workers. For a code that people read or type use `randomCode`.
 *
 * `@telperion/node-utils/crypto` has the same function on `node:crypto`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { randomToken } from "@telperion/js-utils/crypto";
 *
 * randomToken();   // e.g. 'q3mX0v7…' (43 characters)
 * randomToken(16); // 22 characters
 * ```
 * * * *
 * @param bytes Number of random bytes, from 1 to 65536 *(default 32)*
 * @returns The bytes as base64url, using only `A-Z`, `a-z`, `0-9`, `-` and `_`
 * @throws RangeError when `bytes` is not such a number
 */
export function randomToken(bytes = 32): string {
  // The most `getRandomValues` gives at once
  if (!Number.isInteger(bytes) || bytes <= 0 || bytes > 65_536) {
    throw new RangeError(`randomToken needs a byte count from 1 to 65536, got ${bytes}`);
  }

  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}
