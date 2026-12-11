`createApiKeyGuard` makes a guard for machine clients that send one of many API keys as `Authorization: Bearer <key>`, e.g. the keys a tenant makes for its products. The app stores only each key's hash; the guard hashes the presented key (SHA-256 in hex by default) and `find` looks the hash up, e.g. through a unique index. Unlike `createBearerTokenGuard` (one fixed token), the keys live in the database and each belongs to something: the guard hands that to the handler.

```typescript
import { createApiKeyGuard } from '@telperion/nest-pack/auth';
import { randomToken, sha256 } from '@telperion/node-utils/crypto';

// Making a key: show it once, keep its hash and a short prefix to tell keys apart
const key = `pdk_${tenantId}_${randomToken(32)}`;
await keys.save({ tenantId, hash: sha256(key, 'hex'), prefix: key.slice(0, 16) });

export const ProductKeyGuard = createApiKeyGuard({
  inject: [getRepositoryToken(TenantApiKey)],
  format: /^pdk_[a-z0-9-]+_[A-Za-z0-9_-]{43}$/,
  find: (hash, _request, keys: Repository<TenantApiKey>) => keys.findOneBy({ hash, revokedAt: IsNull() }),
  touch: (key, _request, keys: Repository<TenantApiKey>) => keys.update(key.id, { lastUsedAt: new Date() }),
  unauthorized: () => new HttpException({ code: 'invalid_api_key' }, HttpStatus.UNAUTHORIZED),
});

@Controller('v1/subscriptions')
@UseGuards(ProductKeyGuard)
export class SubscriptionsController {
  @Get()
  list(@ProductKeyGuard.entity() key: TenantApiKey) {}
}
```

| Request | Answer |
| --- | --- |
| no `Authorization: Bearer` header | **401** `unauthorized` |
| a key that doesn't match `format` | **401** `unauthorized`, without calling `find` |
| `find` gives `null` or `undefined` (unknown or revoked) | **401** `unauthorized` |
| otherwise | passes; the entity is on `@ProductKeyGuard.entity()` and `ProductKeyGuard.entityOf(request)`, and `touch` runs |

The key is found by its hash, so the lookup reveals nothing through its timing: guessing a stored hash needs the key itself. `touch` runs after the request passed and does not delay it; a failure is logged with Nest's `Logger`.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `find` | | `(hash, request, ...deps)`: what the key belongs to, or `null`/`undefined`; may be async |
| `inject` | `[]` | Providers handed to `find` and `touch` |
| `format` | any key | A `RegExp` the key must match (no `g` or `y` flag) |
| `hash` | `sha256(key, 'hex')` | How a key becomes the stored hash |
| `touch` | none | `(entity, request, ...deps)`, e.g. to set the key's last use; not awaited |
| `unauthorized` | `'Unauthorized'` | The 401's message, or `(request) => HttpException` |
