import { request as httpRequest } from 'node:http';

import { Controller, Get, Injectable, type INestApplication, type MiddlewareConsumer, Module, type NestModule, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { subdomainOf } from '@telperion/js-utils/url';

import { createHostResolver } from './create-host-resolver';

interface Tenant {
  id: string;
  slug: string;
}

/** The tenants of `<slug>.example.com`; `example.com` itself has none */
@Injectable()
class TenantsService {
  readonly lookups: string[] = [];
  private readonly tenants: Tenant[] = [{ id: 't1', slug: 'acme' }];

  byHost(host: string): Promise<Tenant | null | undefined> {
    this.lookups.push(host);

    const slug = subdomainOf(host, 'example.com');

    return Promise.resolve(slug === null ? null : this.tenants.find(tenant => tenant.slug === slug));
  }
}

const TenantResolver = createHostResolver({
  inject: [TenantsService],
  resolve: (host, _request, tenants: TenantsService) => tenants.byHost(host),
  notFound: 'No such tenant',
});
/** A second resolver: a fixed entity, kept in a named property, the host read from a header of its own */
const SiteResolver = createHostResolver<string, { headers: Record<string, string | string[] | undefined> }>({
  resolve: host => `site of ${host}`,
  host: request => String(request.headers['x-site'] ?? ''),
  property: 'site',
});

@Controller('tenant')
class TenantController {
  @Get()
  tenant(@TenantResolver.resolved() tenant: Tenant | null, @Req() request: object) {
    return { tenant, viaOf: TenantResolver.of(request), resolved: TenantResolver.of(request) !== undefined };
  }

  @Get('throws')
  throws() {
    return { ok: true };
  }
}

@Controller('site')
class SiteController {
  @Get()
  site(@SiteResolver.resolved() site: string, @Req() request: { site?: string }) {
    return { site, property: request.site, tenant: TenantResolver.of(request) === undefined ? 'not resolved' : 'resolved' };
  }
}

@Module({ controllers: [TenantController, SiteController], providers: [TenantsService, TenantResolver, SiteResolver] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantResolver).forRoutes(TenantController);
    consumer.apply(SiteResolver).forRoutes(SiteController);
  }
}

describe('createHostResolver', () => {
  let app: INestApplication;
  let port: number;
  /** GET with a Host header of its own, which fetch does not allow */
  const call = (path: string, headers: Record<string, string>) =>
    new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      const request = httpRequest({ host: '127.0.0.1', port, path, headers }, response => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown }));
      });
      request.on('error', reject);
      request.end();
    });

  beforeAll(async () => {
    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testing.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    port = Number(new URL(await app.getUrl()).port);
  });

  afterAll(() => app.close());

  it('keeps the entity of the host on the request', async () => {
    expect(await call('/tenant', { host: 'acme.example.com:8080' })).toEqual({
      status: 200,
      body: { tenant: { id: 't1', slug: 'acme' }, viaOf: { id: 't1', slug: 'acme' }, resolved: true },
    });
  });

  it('reads the host in lower case and without the port', async () => {
    const tenants = app.get(TenantsService);
    tenants.lookups.splice(0);

    expect(await call('/tenant', { host: 'ACME.Example.com:8080' })).toMatchObject({ status: 200 });
    expect(tenants.lookups).toEqual(['acme.example.com']);
  });

  it('keeps null for a host served without an entity', async () => {
    expect(await call('/tenant', { host: 'example.com' })).toEqual({ status: 200, body: { tenant: null, viaOf: null, resolved: true } });
  });

  it.each(['globex.example.com', 'example.org', 'a.acme.example.com'])('answers 404 for %s before the route runs', async host => {
    expect(await call('/tenant', { host })).toMatchObject({ status: 404, body: { message: 'No such tenant' } });
    expect(await call('/tenant/throws', { host })).toMatchObject({ status: 404 });
  });

  it('reads the host as the option says and keeps the entity in the named property', async () => {
    expect(await call('/site', { host: 'acme.example.com', 'x-site': 'docs.example.net' })).toEqual({
      status: 200,
      body: { site: 'site of docs.example.net', property: 'site of docs.example.net', tenant: 'not resolved' },
    });
  });

  it('declares one constructor parameter per injected provider', () => {
    // Compilers that emit decorator metadata write `[Object]` for the constructor's rest parameter
    expect(Reflect.getMetadata('design:paramtypes', createHostResolver({ resolve: () => null }))).toEqual([]);
    expect(Reflect.getMetadata('design:paramtypes', createHostResolver({ inject: [TenantsService], resolve: () => null }))).toHaveLength(1);
  });
});
