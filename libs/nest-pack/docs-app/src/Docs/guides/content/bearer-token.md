## A token for one route

Creates a guard that lets a request through when its `Authorization: Bearer <token>` header carries one fixed token, e.g. for a Prometheus `/metrics` endpoint or an internal webhook. The token is compared with `safeEqual` of [`@telperion/node-utils/crypto`](https://github.com/telperiontech/telperion/tree/main/libs/node-utils#safe-equal), in constant time and without revealing its length.

```typescript
import { createBearerTokenGuard } from '@telperion/nest-pack/auth';
import { CONTENT_TYPE, processFamilies } from '@telperion/node-utils/promtext';
import { ConfigService } from '@nestjs/config';

export const MetricsTokenGuard = createBearerTokenGuard({
  inject: [ConfigService],
  token: (config: ConfigService) => config.get<string>('METRICS_TOKEN'),
});

@Controller('metrics')
@UseGuards(MetricsTokenGuard)
export class MetricsController {
  @Get()
  @Header('Content-Type', CONTENT_TYPE)
  @Header('Cache-Control', 'no-store')
  metrics(): string {
    return processFamilies();
  }
}
```

| Request | Answer |
| --- | --- |
| `Authorization: Bearer <token>` (scheme in any case) | passes |
| no header, another scheme or a wrong token | **401** `unauthorizedMessage` (`'Unauthorized'`) |
| any, while the token is unset or empty | **404**, as if the route did not exist; **401** with `whenUnset: 'unauthorized'` |

| Option | Default | Description |
| --- | --- | --- |
| `token` | | Reads the token from the providers in `inject`, once when Nest creates the guard |
| `inject` | `[]` | Providers handed to `token`, e.g. `[ConfigService]` |
| `whenUnset` | `'not-found'` | `'not-found'` or `'unauthorized'` while no token is configured |
| `unauthorizedMessage` | `'Unauthorized'` | Message of the 401 answer |

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a real Nest app on [`NestFetch`](/nest-pack/fetch/nest-fetch): `/metrics` is guarded by the configured `METRICS_TOKEN`, and `/exports` by a guard whose `EXPORTS_TOKEN` is not configured. The app's config stands in for `ConfigService`. Each row sends its own `Authorization` header and shows what Nest answered.

<!-- demo: bearer-token -->
