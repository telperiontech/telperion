/**
 * Returns the Web Crypto `SubtleCrypto` of the current environment, or throws a clear error when there is none
 *
 * `crypto.subtle` exists in browsers only in secure contexts (HTTPS, `localhost`), and in Node.js 19+, Deno, Bun
 * and workers. On a plain-HTTP page it is `undefined`, and calling it fails with an unhelpful `TypeError`.
 *
 * #### Example
 * ```typescript
 * import { getSubtle } from "@telperion/js-utils/crypto";
 *
 * const digest = await getSubtle().digest('SHA-256', data);
 * ```
 *
 * @returns The environment's `SubtleCrypto`
 * @throws `Error` when Web Crypto is not available, e.g. on a page that is not a secure context
 */
export function getSubtle(): SubtleCrypto {
  const subtle = (globalThis as { crypto?: Partial<Crypto> }).crypto?.subtle;

  if (!subtle) {
    throw new Error(
      'Web Crypto (crypto.subtle) is not available here. Browsers expose it only in secure contexts (HTTPS or localhost); ' +
        'Node.js needs version 19 or later.',
    );
  }

  return subtle;
}
