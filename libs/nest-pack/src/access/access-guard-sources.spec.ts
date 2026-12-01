import { Controller, Get, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createAccessGuard } from './create-access-guard';

const known = new Set(['alpha', 'beta']);

/**
 * Resolves known ids to themselves, so the handler shows which value the guard read
 */
function guardFrom(from?: Parameters<typeof createAccessGuard>[0]['from']) {
  return createAccessGuard({
    param: 'projectId',
    from,
    resolve: (projectId: string) => (known.has(projectId) ? projectId : null),
    allows: () => true,
  });
}

const ParamsOrBodyGuard = guardFrom(['params', 'body']);
const BodyGuard = guardFrom('body');
const QueryGuard = guardFrom('query');
const DefaultGuard = guardFrom();

@Controller('sources')
class SourcesController {
  @Post('either/:projectId')
  @ParamsOrBodyGuard.require()
  eitherWithParam(@ParamsOrBodyGuard.access() id: string) {
    return { id };
  }

  @Post('either')
  @ParamsOrBodyGuard.require()
  eitherWithoutParam(@ParamsOrBodyGuard.access() id: string) {
    return { id };
  }

  @Post('body/:projectId')
  @BodyGuard.require()
  body(@BodyGuard.access() id: string) {
    return { id };
  }

  @Get('query')
  @QueryGuard.require()
  query(@QueryGuard.access() id: string) {
    return { id };
  }

  @Post('default')
  @DefaultGuard.require()
  fallback(@DefaultGuard.access() id: string) {
    return { id };
  }
}

describe('createAccessGuard sources', () => {
  let app: INestApplication;
  let base: string;

  function call(method: 'GET' | 'POST', path: string, body?: unknown) {
    return fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [SourcesController] }).compile();

    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  it('should use the first source holding a string', async () => {
    expect(await call('POST', '/sources/either/alpha', { projectId: 'beta' })).toEqual({ status: 201, body: { id: 'alpha' } });
    expect(await call('POST', '/sources/either', { projectId: 'beta' })).toEqual({ status: 201, body: { id: 'beta' } });
  });

  it('should skip sources without a string value', async () => {
    expect(await call('POST', '/sources/either', { projectId: 42 })).toMatchObject({ status: 404 });
    expect(await call('POST', '/sources/either', ['alpha'])).toMatchObject({ status: 404 });
    expect(await call('POST', '/sources/either')).toMatchObject({ status: 404 });
  });

  it('should read only the given source', async () => {
    expect(await call('POST', '/sources/body/alpha', { projectId: 'beta' })).toEqual({ status: 201, body: { id: 'beta' } });
    expect(await call('POST', '/sources/body/alpha', {})).toMatchObject({ status: 404 });
    expect(await call('POST', '/sources/default', { projectId: 'alpha' })).toMatchObject({ status: 404 });
  });

  it('should read the query string', async () => {
    expect(await call('GET', '/sources/query?projectId=beta')).toEqual({ status: 200, body: { id: 'beta' } });
    expect(await call('GET', '/sources/query')).toMatchObject({ status: 404 });
  });

  it('should answer 404 for repeated query parameters', async () => {
    expect(await call('GET', '/sources/query?projectId=alpha&projectId=beta')).toMatchObject({ status: 404 });
  });
});
