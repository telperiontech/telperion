import { Controller, type INestApplication, Module, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { type RawJson, RawJsonBody } from './raw-json-body';

@Controller('hooks')
class HooksController {
  @Post('small')
  small(@RawJsonBody({ limit: 32 }) body: RawJson) {
    return { raw: body.raw.toString('base64'), json: body.json };
  }

  @Post('any')
  any(@RawJsonBody() body: RawJson) {
    return { size: body.raw.length };
  }
}

@Module({ controllers: [HooksController] })
class HooksModule {}

/** Starts the app with or without Nest's `rawBody` option */
async function start(rawBody: boolean) {
  const app: INestApplication = (await Test.createTestingModule({ imports: [HooksModule] }).compile()).createNestApplication({ logger: false, rawBody });

  await app.listen(0, '127.0.0.1');

  const base = await app.getUrl();
  const post = (path: string, body: string, type = 'application/json') =>
    fetch(`${base}${path}`, { method: 'POST', body, headers: { 'content-type': type } }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));

  return { app, post };
}

describe('RawJsonBody', () => {
  let context: Awaited<ReturnType<typeof start>>;

  beforeAll(async () => {
    context = await start(true);
  });
  afterAll(() => context.app.close());

  it('gives the bytes as they arrived and their JSON', async () => {
    const body = '{ "a" : 1 }';

    expect(await context.post('/hooks/small', body)).toEqual({ status: 201, body: { raw: Buffer.from(body).toString('base64'), json: { a: 1 } } });
  });

  it('answers 413 above the limit', async () => {
    expect(await context.post('/hooks/small', JSON.stringify({ text: 'x'.repeat(40) }))).toMatchObject({ status: 413 });
    expect(await context.post('/hooks/any', JSON.stringify({ text: 'x'.repeat(40) }))).toEqual({ status: 201, body: { size: 51 } });
  });

  it('answers 400 for a body that is not JSON', async () => {
    expect(await context.post('/hooks/any', 'not json', 'text/plain')).toMatchObject({ status: 400 });
  });

  it('answers 400 when the app keeps no raw body', async () => {
    const plain = await start(false);

    expect(await plain.post('/hooks/any', '{}')).toMatchObject({ status: 400 });
    await plain.app.close();
  });
});
