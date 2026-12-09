import { createHash } from 'node:crypto';

import { Controller, Get, Module, UseGuards } from '@nestjs/common';

import { createBearerTokenGuard } from '../../auth/create-bearer-token-guard';
import { NestFetch } from '../nest-fetch';
import type { NestFetchApp } from '../nest-fetch-options';

// `safeEqual` of node-utils, under the bearer token guard, gets the stand-in, as a bundler's alias gives it
vi.mock('node:crypto', async () => {
  const standIn = await import('./crypto');

  return { ...standIn, createHash: vi.fn(standIn.createHash) };
});

const TokenGuard = createBearerTokenGuard({ token: () => 's3cr3t' });

@Controller('metrics')
@UseGuards(TokenGuard)
class MetricsController {
  @Get()
  metrics() {
    return 'up 1';
  }
}

@Module({ controllers: [MetricsController] })
class AppModule {}

describe('the crypto stand-in under the bearer token guard', () => {
  const origin = 'https://app.example.com';
  let nest: NestFetchApp;

  beforeAll(async () => {
    nest = await NestFetch.create(AppModule, { logger: false });
  });

  afterAll(() => nest.app.close());

  const status = (authorization?: string) =>
    nest.handle(new Request(`${origin}/metrics`, { headers: authorization ? { authorization } : {} })).then(({ status }) => status);

  it('lets the right token through and stops a wrong, a longer or a missing one', async () => {
    expect(await Promise.all(['Bearer s3cr3t', 'Bearer s3cr3T', 'Bearer s3cr3t-and-more', undefined].map(status))).toEqual([200, 401, 401, 401]);
    expect(createHash).toHaveBeenCalledWith('sha256');
  });
});
