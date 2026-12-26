## One call in main.ts

`bootstrapService(AppModule, options)` creates the service's Express app with the usual setup and starts it:

- `trust proxy` from `TRUST_PROXY` (read by [`parseTrustProxy`](/node-utils/env/parse-trust-proxy) of `@telperion/node-utils/env`; default `1`, the first hop), for a service behind a reverse proxy
- `helmet` without a `Content-Security-Policy` (an API answers JSON; pages set their own policy), signed cookies with `COOKIE_SECRET` (`cookie-parser`), and CORS with credentials for the comma-separated `CORS_ORIGINS`, exposing the `exposedHeaders`
- a global `ValidationPipe` with `whitelist` and `transform`
- the `handlers`, before the routes, on every path (e.g. the [assets of a single-page app](./spa))
- URI versioning: with `apiVersion: '1'` every route is under `/v1`
- shutdown hooks, `GET /health` answering `{ "status": "ok" }` (or a [health check](./health) of the service's dependencies), and the API document (Swagger UI, bearer auth) at `/docs`, its JSON at `/docs-json`

It listens on `PORT`, or else `defaultPort`, and answers the started app.

```typescript
// main.ts
import { bootstrapService } from '@telperion/nest-pack/bootstrap';

await bootstrapService(AppModule, {
  title: 'Accounts',
  description: 'OpenID Connect provider: accounts, sign-in, tokens.',
  defaultPort: 3000,
  apiVersion: '1',
});
```

The entry point needs `@nestjs/platform-express`, `@nestjs/swagger`, `helmet` and `cookie-parser`.

## Settings and options

The variables come from `env`, `process.env` by default. It is read once the module is created, so the variables of a `.env` file that `ConfigModule.forRoot()` loads are there.

| Option | Default | What it changes |
| --- | --- | --- |
| `docsPath` | `'docs'` | Where the API document is served |
| `documentVersion` | `'1.0'` | The version in the API document |
| `helmet` | `{ contentSecurityPolicy: false }` | Options of `helmet`, over the default |
| `validation` | `{ whitelist: true, transform: true }` | Options of the `ValidationPipe`, over the default |
| `application` | | Options of `NestFactory.create`, e.g. `{ logger: false }` in tests |
| `exposedHeaders` | none | Answer headers browsers on the `CORS_ORIGINS` may read, e.g. `['ETag', 'Idempotent-Replayed']` |
| `keepAliveTimeout` | `120_000` | How long (ms) an idle keep-alive connection stays open |
| `headersTimeout` | `keepAliveTimeout + 1_000` | How long (ms) the server waits for a request's headers; keep it longer than `keepAliveTimeout` |
| `env` | `process.env` | Where `PORT`, `COOKIE_SECRET`, `CORS_ORIGINS` and `TRUST_PROXY` are read |

`bootstrapService.corsOrigins(list)` reads a comma-separated list of origins as `CORS_ORIGINS` is read.

## Behind a reverse proxy

Node closes an idle keep-alive connection after 5 s, while a reverse proxy in front (frp, Traefik, nginx) reuses its idle connections to the service for a minute or more. A request the proxy sends on a connection the service is closing at that moment fails at the proxy, often with the proxy's own error page and no CORS headers. So `bootstrapService` keeps idle connections open for 120 s (`bootstrapService.KEEP_ALIVE_TIMEOUT`), longer than the proxy, and waits 1 s longer for headers. Set `keepAliveTimeout` above your proxy's idle timeout if it keeps connections longer.
