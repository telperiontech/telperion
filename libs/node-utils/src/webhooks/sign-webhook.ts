import { randomToken } from '@telperion/node-utils/crypto/random-token';

import type { WebhookHeaders } from './webhook-headers';
import { type WebhookBody, type WebhookSecrets, webhookSecretList, webhookSignature } from './webhook-signature';

/**
 * Options of {@link signWebhook}
 */
export interface SignWebhookOptions {
  /**
   * The body as it is sent: sign the exact bytes, e.g. the `JSON.stringify` result that becomes the request body
   */
  body: WebhookBody;

  /**
   * The receiver's secret (`whsec_<base64>`), or several: each gives a signature, e.g. the new and the previous one
   * while a receiver moves to a rotated secret
   */
  secrets: WebhookSecrets;

  /**
   * The message's id. Keep it across retries of the same message, so the receiver can skip duplicates.
   *
   * @default `msg_` and 16 random bytes in base64url
   */
  id?: string;

  /**
   * When the message is sent, as a `Date` or milliseconds since the epoch; sent in whole seconds
   *
   * @default now
   */
  timestamp?: Date | number;
}

/**
 * #### Sign Webhook
 *
 * Signs a webhook as the [Standard Webhooks](https://www.standardwebhooks.com/) specification defines it: an
 * HMAC-SHA256 of `<id>.<timestamp>.<body>` with each secret, returned as the `webhook-id`, `webhook-timestamp` and
 * `webhook-signature` headers to send with the body. The receiver checks them with {@link verifyWebhook} or any
 * Standard Webhooks library.
 *
 * * * *
 * Example:
 * ```typescript
 * import { signWebhook } from '@telperion/node-utils/webhooks';
 *
 * const body = JSON.stringify({ type: 'subscription.updated', data });
 * const headers = signWebhook({ id: delivery.id, body, secrets: [tenant.webhookSecret, tenant.previousWebhookSecret] });
 *
 * await fetch(tenant.webhookUrl, { method: 'POST', body, headers: { ...headers, 'content-type': 'application/json' } });
 * ```
 * * * *
 * @param options The body, the secrets, and optionally the id and the time
 * @returns The headers to send
 * @throws RangeError when no secret is given
 */
export function signWebhook({ body, secrets, id = `msg_${randomToken(16)}`, timestamp = Date.now() }: SignWebhookOptions): WebhookHeaders {
  const list = webhookSecretList(secrets);

  if (list.length === 0) throw new RangeError('signWebhook needs at least one secret');

  const seconds = Math.floor(new Date(timestamp).getTime() / 1000);

  return {
    'webhook-id': id,
    'webhook-timestamp': String(seconds),
    'webhook-signature': list.map(secret => webhookSignature(secret, id, seconds, body)).join(' '),
  };
}
