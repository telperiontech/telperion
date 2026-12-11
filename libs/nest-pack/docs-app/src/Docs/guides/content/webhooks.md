`@RawJsonBody()` gives a webhook route the request body's bytes as they arrived and their parsed JSON, so it can check a signature over the exact bytes (e.g. with `verifyWebhook` of [`@telperion/node-utils/webhooks`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#webhooks)) and then read the payload. Create the app with Nest's `rawBody: true`; with `bootstrapService`, pass `application: { rawBody: true }`.

```typescript
import { RawJsonBody, type RawJson } from '@telperion/nest-pack/webhooks';
import { verifyWebhook } from '@telperion/node-utils/webhooks';

@Controller('webhooks')
export class WebhooksController {
  @Post('billing')
  @HttpCode(204)
  receive(@RawJsonBody({ limit: 64 * 1024 }) body: RawJson, @Headers() headers: Record<string, string>) {
    verifyWebhook({ headers, body: body.raw, secrets: this.config.webhookSecret });
    return this.events.handle(body.json);
  }
}
```

| Request | Answer |
| --- | --- |
| no raw body (not `application/json`, or the app lacks `rawBody: true`) | **400** |
| larger than `limit` bytes | **413** |
| not valid JSON | **400** |
| otherwise | the handler gets `{ raw: Buffer, json: unknown }` |

`limit` can only lower the app's body-parser limit (Express' default is 100 kB), which refuses larger bodies before the route runs. `json` is not validated: check its shape before use.
