import type { IncomingHttpHeaders } from 'node:http';

import { type VerifiedWebhook, verifyWebhook, type VerifyWebhookOptions } from '@telperion/node-utils/webhooks/verify-webhook';
import type { WebhookSecrets } from '@telperion/node-utils/webhooks/webhook-signature';

/**
 * One request a {@link WebhookReceiver} got
 *
 * @typeParam T What the body holds, once parsed
 */
export class ReceivedWebhook<T = unknown> {
  /**
   * @param method The request's method, e.g. `'POST'`
   * @param path Its path and query string, e.g. `'/hook'`
   * @param headers Its headers, names in lower case
   * @param body Its raw body, exactly as it arrived
   */
  constructor(
    readonly method: string,
    readonly path: string,
    readonly headers: IncomingHttpHeaders,
    readonly body: string,
  ) {}

  /**
   * The body parsed as JSON; throws a `SyntaxError` when it is not JSON
   */
  get data(): T {
    return JSON.parse(this.body) as T;
  }

  /**
   * Checks the request's [Standard Webhooks](https://www.standardwebhooks.com/) signature, see {@link verifyWebhook}
   *
   * @param secrets The secret (`whsec_<base64>`) the sender signs with, or several
   * @param options `tolerance` and `now` of {@link verifyWebhook}
   * @returns The message's id and time
   * @throws WebhookVerificationError when the signature does not hold
   */
  verify(secrets: WebhookSecrets, options: Pick<VerifyWebhookOptions, 'tolerance' | 'now'> = {}): VerifiedWebhook {
    return verifyWebhook({ ...options, headers: this.headers, body: this.body, secrets });
  }
}
