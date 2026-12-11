/**
 * Why {@link verifyWebhook} refused a webhook:
 *
 * - `'missing-header'`: no `webhook-id`, `webhook-timestamp` or `webhook-signature`
 * - `'invalid-timestamp'`: `webhook-timestamp` is not a whole number of seconds
 * - `'timestamp-out-of-range'`: the timestamp is further from now than the tolerance (an old message replayed, or a
 *   clock off)
 * - `'no-matching-signature'`: no signature matches any of the secrets
 */
export type WebhookVerificationFailure = 'missing-header' | 'invalid-timestamp' | 'timestamp-out-of-range' | 'no-matching-signature';

/**
 * Thrown by {@link verifyWebhook} for a webhook it refuses; answer it with 400 or 401
 */
export class WebhookVerificationError extends Error {
  override readonly name = 'WebhookVerificationError';

  /**
   * @param reason Why the webhook was refused
   */
  constructor(readonly reason: WebhookVerificationFailure) {
    super(`The webhook was refused: ${reason}`);
  }
}
