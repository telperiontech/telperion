import { createHmac } from 'node:crypto';

import { webhookSecretKey } from './webhook-secret';

/**
 * A webhook's body: the exact bytes that are sent, or their text (UTF-8)
 */
export type WebhookBody = string | Buffer | Uint8Array;

/**
 * The `v1,<base64>` signature of a webhook with one secret: HMAC-SHA256 of `<id>.<timestamp>.<body>`,
 * as the Standard Webhooks specification defines it
 *
 * @param secret The secret, `whsec_<base64>`
 * @param id The `webhook-id`
 * @param timestamp The `webhook-timestamp` as sent, in seconds since the epoch
 * @param body The body
 * @returns The signature with its version, e.g. `v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=`
 */
export function webhookSignature(secret: string, id: string, timestamp: number | string, body: WebhookBody): string {
  return `v1,${createHmac('sha256', webhookSecretKey(secret)).update(`${id}.${timestamp}.`).update(body).digest('base64')}`;
}

/**
 * The secrets of a webhook, one or several (e.g. the current and the previous one during a rotation)
 */
export type WebhookSecrets = string | readonly string[];

/**
 * Lists one or several secrets as an array
 *
 * @param secrets One secret or several
 * @returns The secrets, without empty ones
 */
export function webhookSecretList(secrets: WebhookSecrets): readonly string[] {
  return ([] as string[]).concat(secrets).filter(Boolean);
}
