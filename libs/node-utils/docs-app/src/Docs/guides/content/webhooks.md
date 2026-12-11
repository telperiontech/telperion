`@telperion/node-utils/webhooks` signs and verifies webhooks as the [Standard Webhooks](https://www.standardwebhooks.com/) specification defines them. A receiver can check them with this package or with any Standard Webhooks library, in any language.

## The format
Every delivery carries three headers:

- `webhook-id`: the message's id, the same on every retry, so the receiver can skip duplicates
- `webhook-timestamp`: when it was sent, in seconds since the epoch
- `webhook-signature`: `v1,<base64>` signatures, separated by spaces: HMAC-SHA256 of `<id>.<timestamp>.<body>`

A secret is `whsec_` and the HMAC key in base64. Give every receiver its own.

## Sending
```typescript
import { generateWebhookSecret, signWebhook } from '@telperion/node-utils/webhooks';

const secret = generateWebhookSecret(); // show it to the receiver once, store it encrypted

const body = JSON.stringify({ type: 'subscription.updated', data });
const headers = signWebhook({ id: delivery.id, body, secrets: receiver.secret });

await fetch(receiver.url, { method: 'POST', body, headers: { ...headers, 'content-type': 'application/json' } });
```

Sign the exact bytes you send. Keep `id` across retries of the same message; without one, `signWebhook` makes a random `msg_…` id.

## Receiving
Verify the **raw** body, before parsing it: a body that was parsed and serialized again has other bytes and does not match.

```typescript
import { verifyWebhook, WebhookVerificationError } from '@telperion/node-utils/webhooks';

try {
  const { id, timestamp } = verifyWebhook({ headers: request.headers, body: request.rawBody, secrets: config.webhookSecret });
  const event = JSON.parse(request.rawBody.toString());
} catch (error) {
  if (error instanceof WebhookVerificationError) throw new UnauthorizedException(error.reason);
  throw error;
}
```

`verifyWebhook` refuses a delivery with a `WebhookVerificationError` whose `reason` is:

- `missing-header`: one of the three headers is missing
- `invalid-timestamp`: the timestamp is not whole seconds
- `timestamp-out-of-range`: it is further than `tolerance` (default 5 minutes) from now, either way: an old message replayed, or a clock that is off
- `no-matching-signature`: no `v1` signature matches any of the secrets

In NestJS, `@RawJsonBody()` of `@telperion/nest-pack/webhooks` gives the raw body and the parsed JSON together.

## Rotating a secret
Pass several secrets on both sides. The sender signs with the new and the previous secret for a while, so a receiver that still knows only the previous one keeps accepting deliveries:

```typescript
signWebhook({ body, secrets: [receiver.secret, receiver.previousSecret] });
```

A receiver that knows both accepts a match with either:

```typescript
verifyWebhook({ headers, body, secrets: [config.webhookSecret, config.previousWebhookSecret] });
```
