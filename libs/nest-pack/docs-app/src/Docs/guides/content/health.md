## Named checks

`createHealthCheck` creates a middleware that answers `GET /health` from named checks of what the service depends on: its databases, Redis, a storage folder. All of them run at once, on every request:

| Checks | Status | Body |
| --- | --- | --- |
| all pass | **200** | `{ "status": "ok", "failing": [] }` |
| only `optional` ones fail | **200** | `{ "status": "degraded", "failing": ["cache"] }` |
| any other fails | **503** | `{ "status": "error", "failing": ["database"] }` |

```typescript
import { createHealthCheck } from '@telperion/nest-pack/health';

export const HealthCheck = createHealthCheck({
  inject: [DataSource, RedisClient],
  checks: (database: DataSource, redis: RedisClient) => ({
    database: () => database.query('SELECT 1'),
    cache: () => redis.ping(),
  }),
  optional: ['cache'], // the service works without it, only slower
});

@Module({ providers: [HealthCheck] })
export class AppModule {}

await bootstrapService(AppModule, { title: 'Acme', description: '…', defaultPort: 3000, handlers: [HealthCheck] });
```

- `checks`: any number of named functions, made from the `inject` providers. A check passes when it returns or its promise resolves, and fails when it throws, rejects or takes longer than `timeout` (default `3000` ms). Convert an Observable with `firstValueFrom`
- `optional`: the checks the service works without. Every other check is required
- `path` (default `'/health'`): other paths pass through

The answer is public, so it says which checks fail and never why. The log does, once when a check starts failing (`database failed: connect ECONNREFUSED …`, `cache failed: no answer within 3000 ms`) and once when it recovers, not on every request.

As one of the `handlers` of [`bootstrapService`](./service-bootstrap) it answers before guards, rate limits and the service's own `/health`. Express only.
