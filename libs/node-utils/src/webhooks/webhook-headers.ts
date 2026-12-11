/**
 * The headers of a Standard Webhooks request, as {@link signWebhook} returns them
 * (a type, not an interface, so it fits a `Record<string, string>` of headers)
 */
export type WebhookHeaders = {
  /** The message's unique id; the same on every retry, so a receiver can skip duplicates */
  'webhook-id': string;
  /** When the message was sent, in seconds since the epoch */
  'webhook-timestamp': string;
  /** One `v1,<base64>` signature per secret, separated by spaces */
  'webhook-signature': string;
};

/**
 * Headers {@link verifyWebhook} reads: Node's or Express' `request.headers`, or a fetch `Headers`
 */
export type WebhookHeadersInput = Headers | Record<string, string | readonly string[] | undefined>;

/**
 * Turns either kind of headers into a fetch `Headers`, whose names are case-insensitive
 *
 * @param headers Node's or fetch's headers
 * @returns The same headers as `Headers`; several values of a name joined with `, `
 */
export function toFetchHeaders(headers: WebhookHeadersInput): Headers {
  return headers instanceof Headers
    ? headers
    : new Headers(Object.entries(headers).flatMap(([name, value]) => (value === undefined ? [] : [[name, ([] as string[]).concat(value).join(', ')] as [string, string]])));
}
