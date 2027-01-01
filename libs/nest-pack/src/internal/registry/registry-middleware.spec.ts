import { Injectable, type InjectionToken, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ByteLimitError } from '@telperion/js-utils/bytes/collect-bytes';
import type { Request, Response } from 'express';

import { RegistryClient } from '../../../testing/registry/registry-client';
import { NpmRegistryError } from '../../npm-registry/npm-registry-error';
import type { ArtifactStorage } from './artifact-storage';
import { RegistryMiddleware } from './registry-middleware';
import { registryMiddlewareType } from './registry-middleware-type';
import type { RegistryDownloadRecord, RegistryOptions } from './registry-options';
import { MemoryArtifactStorage } from './testing/memory-artifact-storage';

type Options = RegistryOptions<string, readonly InjectionToken[], undefined, ArtifactStorage>;

const TOKEN = 'p'.repeat(32);
/** A registry whose paths are packages: reading one is a download */
const start = async (options: Partial<Options> = {}, fail: (response: Response) => void = () => undefined) => {
  const logger = new Logger('Registry');
  const errors = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

  @Injectable()
  class Registry extends RegistryMiddleware<string, readonly InjectionToken[], undefined, ArtifactStorage, RegistryDownloadRecord<string>> {
    constructor() {
      super(
        {
          logger,
          Failure: NpmRegistryError,
          realm: 'default',
          unauthorized: { missing: 'missing', invalid: 'invalid' },
          tooLarge: limit => `more than ${limit}`,
          send: (response, { status, message, headers }) => response.status(status).set(headers).send(message),
        },
        {
          url: () => 'https://packages.example.com/',
          publishToken: () => TOKEN,
          authenticate: token => (token === 'reader' ? token : undefined),
          store: () => undefined,
          artifacts: () => new MemoryArtifactStorage(),
          ...options,
        },
        [],
      );
    }

    protected override async answer(request: Request, response: Response, path: string): Promise<void> {
      const principal = await this.signIn.authenticate(request);
      const text = this.byMethod({ GET: 'read', PUT: 'published' }, request);

      if (request.method === 'PUT') {
        this.requirePublisher(principal);
      }
      fail(response);

      const readable = await this.mayRead(principal, path);
      await this.record(request, principal, { name: path, version: '1.0.0' }, path);
      response.send(readable ? text : 'hidden');
    }
  }

  const { handler } = registryMiddlewareType(Registry, []);
  const app = (await Test.createTestingModule({ providers: [Registry] }).compile()).createNestApplication({ logger: false });
  app.use(handler(app));
  await app.listen(0, '127.0.0.1');

  const client = new RegistryClient((app.getHttpServer() as { address(): { port: number } }).address().port, 'packages.example.com');

  return { app, errors, call: (method: string, path: string, token = 'reader') => client.call(method, path, { token }) };
};

describe('RegistryMiddleware', () => {
  it('signs in, asks who reads what, and records downloads of readers', async () => {
    const downloaded = vi.fn();
    const { app, call } = await start({ canRead: (_reader, name) => name === 'sdk', downloaded });

    expect(await call('GET', '/sdk')).toMatchObject({ status: 200, text: 'read' });
    expect((await call('GET', '/other')).text).toBe('hidden');
    expect((await call('GET', '/other', TOKEN)).text).toBe('read');
    expect(downloaded.mock.calls.map(([download]) => download as unknown)).toEqual(['sdk', 'other'].map(name => expect.objectContaining({ name, version: '1.0.0', reader: 'reader' }) as unknown));
    await app.close();
  });

  it('refuses in the words and the error class of the registry', async () => {
    const { app, call } = await start({ realm: 'acme', unauthorized: { missing: 'Sign in' } });

    expect(await call('GET', '/sdk', '')).toMatchObject({ status: 401, text: 'Sign in', headers: { 'www-authenticate': 'Bearer realm="acme"' } });
    expect(await call('GET', '/sdk', 'guess')).toMatchObject({ status: 401, text: 'invalid' });
    expect((await call('PUT', '/sdk')).status).toBe(403);
    expect(await call('DELETE', '/sdk')).toMatchObject({ status: 405, headers: { allow: 'GET, PUT' } });
    await app.close();
  });

  it('answers errors, and logs the unexpected ones without credentials', async () => {
    const thrown: unknown[] = [new NpmRegistryError(418, 'mine'), new ByteLimitError(5), new Error('no user for reader at https://db.example.com/x?key=1')];
    const { app, errors, call } = await start({}, () => {
      throw thrown.shift();
    });

    expect(await call('GET', '/sdk')).toMatchObject({ status: 418, text: 'mine' });
    expect(await call('GET', '/sdk')).toMatchObject({ status: 413, text: 'more than 5' });
    expect(errors).not.toHaveBeenCalled();
    expect(await call('GET', '/sdk')).toMatchObject({ status: 500, text: 'Internal registry error' });
    expect(errors.mock.calls.flat().join()).toMatch(/^GET \/sdk failed: .*no user for \[credentials\] at https:\/\/db\.example\.com\/x/);
    expect(errors.mock.calls.flat().join()).not.toContain('key=1');
    await app.close();
  });

  it('goes on with a download that could not be recorded', async () => {
    const { app, errors, call } = await start({ downloaded: () => Promise.reject(new Error('database down')) });

    expect((await call('GET', '/sdk')).status).toBe(200);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('The download of sdk was not recorded'));
    await app.close();
  });
});
