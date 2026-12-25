import { Controller, Delete, Get, HttpException, HttpStatus, type INestApplication, Module, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { createSignInGuard } from './create-sign-in-guard';
import type { SignInGuardOptions, SignInGuardRequest } from './sign-in-guard-options';

interface Account {
  id: string;
  email: string;
  verified: boolean;
}

interface Directory {
  /** The account of each session token, with the time of its sign-in */
  sessions: Map<string, { account: Account; authTime: number }>;
  admins: ReadonlySet<string>;
  maxAge: number;
}

type Request = SignInGuardRequest & { headers: { session?: string } };

const DIRECTORY = 'DIRECTORY';
const minutes = (count: number) => count * 60 * 1000;
const ada: Account = { id: 'ada', email: 'ada@example.com', verified: true };
/** The options of an admin guard: the session of a `session` header, a max age and the verified admins of the directory */
const adminOptions: SignInGuardOptions<Account, Request, [Directory]> = {
  inject: [DIRECTORY],
  resolve: ({ headers }, directory) => [directory.sessions.get(headers.session ?? '')].map(found => found && { principal: found.account, authTime: found.authTime })[0],
  maxAge: (directory) => directory.maxAge,
  allows: (account, _request, directory) => account.verified && directory.admins.has(account.email),
  header: 'X-Admin',
};

/** Starts an app with `/admin/me` (GET) and `/admin/people/:id` (DELETE) behind a guard of the given options */
async function start(options: SignInGuardOptions<Account, Request, [Directory]>, directory: Directory) {
  const Guard = createSignInGuard(options);

  @Controller('admin')
  @UseGuards(Guard)
  class AdminController {
    @Get('me')
    me(@Guard.principal() account: Account) {
      return { id: account.id };
    }

    @Delete('people/:id')
    remove(@Guard.principal() account: Account) {
      return { by: account.id };
    }
  }

  @Controller('open')
  class OpenController {
    @Get()
    open(@Guard.principal() account: Account) {
      return { id: account.id };
    }
  }

  @Module({ controllers: [AdminController, OpenController], providers: [{ provide: DIRECTORY, useValue: directory }] })
  class AppModule {}

  const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = testing.createNestApplication({ logger: false });

  await app.listen(0, '127.0.0.1');

  const base = await app.getUrl();
  const call = (method: string, path: string, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, { method, headers }).then(async (response) => ({ status: response.status, body: (await response.json()) as unknown }));
  /** The status alone, for answers without a body (`HEAD`) */
  const status = (method: string, path: string, headers: Record<string, string> = {}) => fetch(`${base}${path}`, { method, headers }).then(response => response.status);

  return { app, call, status };
}

describe('createSignInGuard', () => {
  const directory: Directory = { sessions: new Map(), admins: new Set(['ada@example.com', 'bob@example.com']), maxAge: minutes(15) };
  let context: Awaited<ReturnType<typeof start>>;

  beforeAll(async () => {
    directory.sessions.set('fresh', { account: ada, authTime: Date.now() - minutes(1) });
    directory.sessions.set('stale', { account: ada, authTime: Date.now() - minutes(16) });
    directory.sessions.set('stranger', { account: { id: 'eve', email: 'eve@example.com', verified: true }, authTime: Date.now() });
    directory.sessions.set('unverified', { account: { id: 'bob', email: 'bob@example.com', verified: false }, authTime: Date.now() });
    context = await start(adminOptions, directory);
  });
  afterAll(() => context.app.close());

  it('lets a recent sign-in of an allowed principal through, with the principal on the handler', async () => {
    expect(await context.call('GET', '/admin/me', { session: 'fresh' })).toEqual({ status: 200, body: { id: 'ada' } });
    expect(await context.call('DELETE', '/admin/people/1', { session: 'fresh', 'x-admin': '1' })).toEqual({ status: 200, body: { by: 'ada' } });
  });

  it('answers 401 without a sign-in and with one older than maxAge', async () => {
    expect(await context.call('GET', '/admin/me')).toMatchObject({ status: 401, body: { message: 'Unauthorized' } });
    expect(await context.call('GET', '/admin/me', { session: 'unknown' })).toMatchObject({ status: 401 });
    expect(await context.call('GET', '/admin/me', { session: 'stale' })).toMatchObject({ status: 401 });
    expect(await context.call('DELETE', '/admin/people/1', { 'x-admin': '1' })).toMatchObject({ status: 401 });
  });

  it('answers 403 for principals allows refuses', async () => {
    expect(await context.call('GET', '/admin/me', { session: 'stranger' })).toMatchObject({ status: 403, body: { message: 'Forbidden' } });
    expect(await context.call('GET', '/admin/me', { session: 'unverified' })).toMatchObject({ status: 403 });
  });

  it('answers 403 for a write without the header, and needs no header to read', async () => {
    expect(await context.call('DELETE', '/admin/people/1', { session: 'fresh' })).toMatchObject({ status: 403 });
    expect(await context.status('HEAD', '/admin/me', { session: 'fresh' })).toBe(200);
    expect(await context.status('HEAD', '/admin/me', { session: 'stranger' })).toBe(403);
  });

  it('fails a route that reads the principal without the guard', async () => {
    expect(await context.call('GET', '/open', { session: 'fresh' })).toMatchObject({ status: 500 });
  });

  it('answers with the exceptions of unauthorized and forbidden', async () => {
    const coded = await start(
      {
        ...adminOptions,
        unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
        forbidden: () => new HttpException({ code: 'not_admin' }, HttpStatus.FORBIDDEN),
      },
      directory,
    );

    expect(await coded.call('GET', '/admin/me', { session: 'stale' })).toEqual({ status: 401, body: { code: 'sign_in_required' } });
    expect(await coded.call('DELETE', '/admin/people/1', { session: 'fresh' })).toEqual({ status: 403, body: { code: 'not_admin' } });
    await coded.app.close();
  });

  it('takes messages for its refusals', async () => {
    const worded = await start({ ...adminOptions, unauthorized: 'Sign in again', forbidden: 'Admins only' }, directory);

    expect(await worded.call('GET', '/admin/me')).toMatchObject({ status: 401, body: { message: 'Sign in again' } });
    expect(await worded.call('GET', '/admin/me', { session: 'stranger' })).toMatchObject({ status: 403, body: { message: 'Admins only' } });
    await worded.app.close();
  });

  it('accepts any age, any principal and writes without a header by default', async () => {
    const plain = await start({ inject: [DIRECTORY], resolve: adminOptions.resolve }, directory);

    expect(await plain.call('GET', '/admin/me', { session: 'stale' })).toMatchObject({ status: 200 });
    expect(await plain.call('DELETE', '/admin/people/1', { session: 'stranger' })).toEqual({ status: 200, body: { by: 'eve' } });
    await plain.app.close();
  });

  it('takes a fixed maxAge, Date auth times and an async resolve and allows', async () => {
    const asynchronous = await start(
      {
        inject: [DIRECTORY],
        resolve: async ({ headers }) => (headers.session === 'fresh' ? { principal: ada, authTime: new Date(Date.now() - minutes(2)) } : null),
        maxAge: minutes(1),
        allows: async () => true,
      },
      directory,
    );

    expect(await asynchronous.call('GET', '/admin/me', { session: 'fresh' })).toMatchObject({ status: 401 });
    await asynchronous.app.close();
  });

  it('answers 401 for a sign-in issued before revokedBefore, and lets later ones through', async () => {
    const signedOutAt = new Map<string, number>([['ada', Date.now() - minutes(5)]]);
    const sessions = new Map<string, { authTime: number; issuedAt?: number }>([
      ['before', { authTime: Date.now() - minutes(10) }],
      ['after', { authTime: Date.now() - minutes(1) }],
      ['renewed', { authTime: Date.now() - minutes(10), issuedAt: Date.now() - minutes(1) }],
    ]);
    const revocable = await start(
      {
        ...adminOptions,
        resolve: ({ headers }) => [sessions.get(headers.session ?? '')].map(found => found && { principal: ada, ...found })[0],
        revokedBefore: async (account) => signedOutAt.get(account.id),
        unauthorized: () => new HttpException({ code: 'sign_in_required' }, HttpStatus.UNAUTHORIZED),
      },
      directory,
    );

    expect(await revocable.call('GET', '/admin/me', { session: 'before' })).toEqual({ status: 401, body: { code: 'sign_in_required' } });
    expect(await revocable.call('GET', '/admin/me', { session: 'after' })).toEqual({ status: 200, body: { id: 'ada' } });
    expect(await revocable.call('GET', '/admin/me', { session: 'renewed' })).toEqual({ status: 200, body: { id: 'ada' } });

    signedOutAt.set('ada', Date.now());

    expect(await revocable.call('GET', '/admin/me', { session: 'after' })).toMatchObject({ status: 401 });
    expect(await revocable.call('GET', '/admin/me', { session: 'renewed' })).toMatchObject({ status: 401 });
    await revocable.app.close();
  });

  it('takes a Date or null from revokedBefore, and keeps it in recent()', async () => {
    const revokedAt = { value: null as Date | null };
    const options = { ...adminOptions, revokedBefore: () => revokedAt.value };
    const plain = await start(options, directory);

    expect(await plain.call('GET', '/admin/me', { session: 'fresh' })).toMatchObject({ status: 200 });
    revokedAt.value = new Date();
    expect(await plain.call('GET', '/admin/me', { session: 'fresh' })).toMatchObject({ status: 401 });
    expect(await plain.call('GET', '/admin/me', { session: 'stranger' })).toMatchObject({ status: 401 });
    await plain.app.close();

    const Recent = createSignInGuard(options).recent({ maxAge: minutes(5) });

    @Controller('recent-revoked')
    @UseGuards(Recent)
    class RecentRevokedController {
      @Get()
      get() {
        return {};
      }
    }

    @Module({ controllers: [RecentRevokedController], providers: [{ provide: DIRECTORY, useValue: directory }] })
    class RecentRevokedModule {}

    const app = (await Test.createTestingModule({ imports: [RecentRevokedModule] }).compile()).createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');

    expect((await fetch(`${await app.getUrl()}/recent-revoked`, { headers: { session: 'fresh' } })).status).toBe(401);
    await app.close();
  });

  it('keeps the principal for principalOf only on requests it let through', () => {
    const Guard = createSignInGuard({ resolve: () => null });

    expect(Guard.principalOf({})).toBeUndefined();
  });

  it('declares one constructor parameter per injected provider', () => {
    // Compilers that emit decorator metadata write `[Object]` for the constructor's rest parameter
    expect(Reflect.getMetadata('design:paramtypes', createSignInGuard({ resolve: () => null }))).toEqual([]);
    expect(Reflect.getMetadata('design:paramtypes', createSignInGuard({ inject: [DIRECTORY], resolve: () => null }))).toHaveLength(1);
  });

  it('makes a guard of the same options that needs a more recent sign-in, with its own refusal', async () => {
    const recent = createSignInGuard(adminOptions).recent({
      maxAge: minutes(5),
      unauthorized: () => new HttpException({ code: 'recent_sign_in_required' }, HttpStatus.UNAUTHORIZED),
    });

    @Controller('keys')
    @UseGuards(recent)
    class KeysController {
      @Delete(':id')
      remove(@recent.principal() account: Account) {
        return { by: account.id };
      }
    }

    @Module({ controllers: [KeysController], providers: [{ provide: DIRECTORY, useValue: directory }] })
    class KeysModule {}

    const testing = await Test.createTestingModule({ imports: [KeysModule] }).compile();
    const app = testing.createNestApplication({ logger: false });

    await app.listen(0, '127.0.0.1');

    const base = await app.getUrl();
    const remove = (headers: Record<string, string>) =>
      fetch(`${base}/keys/1`, { method: 'DELETE', headers }).then(async response => ({ status: response.status, body: (await response.json()) as unknown }));

    directory.sessions.set('ten-minutes', { account: ada, authTime: Date.now() - minutes(10) });

    expect(await remove({ session: 'fresh', 'x-admin': '1' })).toEqual({ status: 200, body: { by: 'ada' } });
    expect(await remove({ session: 'ten-minutes', 'x-admin': '1' })).toEqual({ status: 401, body: { code: 'recent_sign_in_required' } });
    expect(await remove({ session: 'stranger', 'x-admin': '1' })).toMatchObject({ status: 403 });
    expect(await remove({ session: 'fresh' })).toMatchObject({ status: 403 });
    await app.close();
  });

  it('keeps the refusal of its guard when recent gives none', async () => {
    const Guard = createSignInGuard({ ...adminOptions, unauthorized: 'Sign in again' }).recent({ maxAge: minutes(5) });

    @Controller('recent')
    @UseGuards(Guard)
    class RecentController {
      @Get()
      get() {
        return {};
      }
    }

    @Module({ controllers: [RecentController], providers: [{ provide: DIRECTORY, useValue: directory }] })
    class RecentModule {}

    const app = (await Test.createTestingModule({ imports: [RecentModule] }).compile()).createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');

    const response = await fetch(`${await app.getUrl()}/recent`, { headers: { session: 'stale' } });

    expect({ status: response.status, body: await response.json() }).toMatchObject({ status: 401, body: { message: 'Sign in again' } });
    await app.close();
  });
});
