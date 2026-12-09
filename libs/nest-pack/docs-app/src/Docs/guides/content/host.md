## Resolving the host

`createHostResolver` creates a middleware that resolves each request's host to an entity before guards and routes run, e.g. the tenant of `acme.example.com` in a multi-tenant app:

- `resolve` gives an entity: it is kept on the request, read with `@Resolver.resolved()` or `Resolver.of(request)`
- `resolve` gives `null`: a host served without an entity (e.g. the base domain), kept as `null`
- `resolve` gives `undefined`: **404** `notFound`, before any guard (sign-in included) runs; errors `resolve` throws answer as they are

`resolve` receives the `inject` providers after the host and the request. The host is Express' `request.hostname` (set `trust proxy` behind a proxy) or else the `Host` header without its port, in lower case; `host` reads it otherwise. `property` keeps the entity under a request property of your choice instead of a symbol. `subdomainOf` of `@telperion/js-utils/url` reads the label of a tenant host.

```typescript
import { createHostResolver } from '@telperion/nest-pack/host';

export const TenantResolver = createHostResolver({
  inject: [TenantsService],
  // null for example.com itself, the tenant of <slug>.example.com, undefined (404) for anything else
  resolve: (host, _request, tenants: TenantsService) => tenants.byHost(host),
});

@Module({ providers: [TenantsService, TenantResolver] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantResolver).exclude('health').forRoutes('*path');
  }
}

@Controller('settings')
export class SettingsController {
  @Get()
  settings(@TenantResolver.resolved() tenant: Tenant | null) {}
}
```
