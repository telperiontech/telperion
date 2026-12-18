import { safeEqual } from '@telperion/node-utils/crypto/safe-equal';

import { toFetchHeaders, type WebhookHeadersInput } from './webhook-headers';
import { type WebhookBody, type WebhookSecrets, webhookSecretList, webhookSignature } from './webhook-signature';
import { WebhookVerificationError } from './webhook-verification-error';

/**
 * Options of {@link verifyWebhook}
 */
export interface VerifyWebhookOptions {
  /**
   * The request's headers: Node's or Express' `request.headers`, or a fetch `Headers`
   */
  headers: WebhookHeadersInput;

  /**
   * The raw body exactly as it arrived; a body parsed and serialized again does not match the signature
   */
  body: WebhookBody;

  /**
   * The secret (`whsec_<base64>`), or several: one matching signature with any of them is enough, e.g. the new and
   * the previous secret during a rotation
   */
  secrets: WebhookSecrets;

  /**
   * How far `webhook-timestamp` may be from now, in milliseconds, either way; refuses replays of old messages
   *
   * @default 5 minutes
   */
  tolerance?: number;

  /**
   * The current time, as a `Date` or milliseconds since the epoch, e.g. in tests
   *
   * @default now
   */
  now?: Date | number;
}

/**
 * A webhook {@link verifyWebhook} accepted
 */
export interface VerifiedWebhook {
  /** The `webhook-id`: skip a message whose id was handled before */
  id: string;
  /** When it was sent */
  timestamp: Date;
}

/**
 * #### Verify Webhook
 *
 * Checks a webhook signed as the [Standard Webhooks](https://www.standardwebhooks.com/) specification defines it, e.g.
 * by {@link signWebhook}:
 *
 * - `webhook-id`, `webhook-timestamp` and `webhook-signature` must be present
 * - the timestamp must be within `tolerance` of now, either way
 * - one of the space-separated `v1,<base64>` signatures must match one of the secrets, compared in constant time;
 *   signatures of other versions are ignored
 *
 * Otherwise it throws a {@link WebhookVerificationError} with the `reason`.
 *
 * * * *
 * Example:
 * ```typescript
 * import { verifyWebhook, WebhookVerificationError } from '@telperion/node-utils/webhooks';
 *
 * const { id } = verifyWebhook({ headers: request.headers, body: request.rawBody, secrets: process.env.BILLING_WEBHOOK_SECRET });
 * const event = JSON.parse(request.rawBody.toString());
 * ```
 * * * *
 * @param options The headers, the raw body, the secrets and the tolerance
 * @returns The message's id and time
 * @throws WebhookVerificationError when the webhook is refused
 */
export function verifyWebhook({ headers, body, secrets, tolerance = 5 * 60 * 1000, now = Date.now() }: VerifyWebhookOptions): VerifiedWebhook {
  const read = toFetchHeaders(headers);
  const [id, timestamp, signatures] = ['webhook-id', 'webhook-timestamp', 'webhook-signature'].map(name => read.get(name));

  if (!id || !timestamp || !signatures) throw new WebhookVerificationError('missing-header');

  if (!/^\d+$/.test(timestamp)) throw new WebhookVerificationError('invalid-timestamp');

  const sent = new Date(Number(timestamp) * 1000);

  if (Math.abs(new Date(now).getTime() - sent.getTime()) > tolerance) throw new WebhookVerificationError('timestamp-out-of-range');

  const presented = signatures.split(' ').filter(signature => signature.startsWith('v1,'));
  const matches = webhookSecretList(secrets).some(secret => {
    const expected = webhookSignature(secret, id, timestamp, body);

    return presented.some(signature => safeEqual(signature, expected));
  });

  if (!matches) throw new WebhookVerificationError('no-matching-signature');

  return { id, timestamp: sent };
}
