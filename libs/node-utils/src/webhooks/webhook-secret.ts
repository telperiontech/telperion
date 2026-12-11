import { randomBytes } from 'node:crypto';

/** The prefix of a Standard Webhooks secret */
const PREFIX = 'whsec_';

/**
 * Creates a Standard Webhooks secret: `whsec_` and random bytes in base64
 *
 * Give each receiver (e.g. each tenant) its own secret, store it encrypted, and show it to the receiver once.
 * The default of 32 bytes gives a 256-bit HMAC key.
 *
 * ```typescript
 * import { generateWebhookSecret } from '@telperion/node-utils/webhooks';
 *
 * const secret = generateWebhookSecret(); // 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw…'
 * ```
 *
 * @param bytes Number of random bytes, a positive integer
 * @returns The secret, `whsec_<base64>`
 * @throws RangeError when `bytes` is not a positive integer
 */
export function generateWebhookSecret(bytes = 32): string {
  if (!Number.isInteger(bytes) || bytes <= 0) {
    throw new RangeError(`generateWebhookSecret needs a positive integer byte count, got ${bytes}`);
  }

  return `${PREFIX}${randomBytes(bytes).toString('base64')}`;
}

/**
 * The HMAC key of a Standard Webhooks secret: the base64 after `whsec_` (the prefix is optional)
 *
 * @param secret A secret, e.g. from {@link generateWebhookSecret}
 * @returns The key bytes; empty when the secret holds no base64
 */
export function webhookSecretKey(secret: string): Buffer {
  return Buffer.from(secret.startsWith(PREFIX) ? secret.slice(PREFIX.length) : secret, 'base64');
}
