import { bytesToBase64Url } from '@telperion/js-utils/bytes/bytes-to-base64-url';
import { getSubtle } from '@telperion/js-utils/crypto/get-subtle';

/**
 * #### PKCE Challenge
 *
 * Derives the PKCE `S256` code challenge from a code verifier (RFC 7636): the base64url SHA-256 of the verifier, without
 * padding. The client keeps the verifier, sends the challenge when it begins, and the verifier when it finishes; the
 * server derives the challenge again and compares.
 *
 * RFC 7636 requires a verifier of 43 to 128 characters from `A-Z`, `a-z`, `0-9`, `-`, `.`, `_` and `~`, as
 * `randomToken()` makes them. This function does not check it.
 *
 * It runs on Web Crypto, so it is asynchronous. `pkceChallenge` of `@telperion/node-utils/crypto` gives the same
 * challenge synchronously, for servers.
 *
 * * * *
 * Example:
 * ```typescript
 * import { pkceChallenge, randomToken } from "@telperion/js-utils/crypto";
 *
 * const verifier = randomToken();
 * const challenge = await pkceChallenge(verifier); // send with code_challenge_method=S256
 * ```
 * * * *
 * @param verifier The code verifier
 * @returns The `S256` code challenge (43 characters)
 * @throws When Web Crypto is not available, e.g. on a page that is not a secure context (see `getSubtle`)
 */
export async function pkceChallenge(verifier: string): Promise<string> {
  return bytesToBase64Url(new Uint8Array(await getSubtle().digest('SHA-256', new TextEncoder().encode(verifier))));
}
