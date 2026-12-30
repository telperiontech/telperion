import { Controller, Get, Logger, Module, Query, Req, Res } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { deriveKey, HmacSeal } from '@telperion/node-utils/crypto';
import { OidcRelyingParty } from '@telperion/node-utils/oidc';
import { HttpSession } from '@telperion/node-utils/testing/http';
import { TestOidcProvider } from '@telperion/node-utils/testing/oidc';
import type { Request, Response } from 'express';

import { bootstrapService } from '../bootstrap/bootstrap-service';
import { OidcSignIn } from './oidc-sign-in';

interface State {
  next: string | null;
}

const web = 'https://app.example.com';
const cookie = { name: 'acme_sign_in', secret: 'only-for-tests', purpose: 'acme sign-in' };

describe('OidcSignIn', () => {
  let app: NestExpressApplication;
  let provider: TestOidcProvider;
  let api: string;
  let http: HttpSession;
  let signIn: OidcSignIn<State, 'email_missing'>;
  let failedWith: unknown[][];
  let warn: ReturnType<typeof vi.spyOn>;

  @Controller('auth')
  class AuthController {
    @Get('login')
    login(@Query('next') next: string | undefined, @Query('prompt') prompt: string | undefined, @Res() response: Response) {
      return signIn.start(response, { next: next ?? null }, prompt === undefined ? {} : { prompt });
    }

    @Get('callback')
    callback(@Req() request: Request, @Res() response: Response) {
      return signIn.finish(request, response);
    }

    @Get('cookies')
    cookies(@Req() request: Request) {
      return Object.keys(request.cookies as object);
    }

    @Get('logout')
    logout(@Query('unavailable') unavailable: string | undefined, @Res() response: Response) {
      return signIn.signOut(response, `${web}/`, unavailable);
    }
  }

  @Module({ controllers: [AuthController] })
  class AppModule {}

  const relyingParty = (providerLogout = true) =>
    new OidcRelyingParty({
      issuerUrl: provider.issuer,
      clientId: 'acme',
      clientSecret: 'only-for-tests',
      scope: 'openid email',
      claims: { email: 'email', name: 'name', trustEmail: false },
      redirectUri: `${api}/auth/callback`,
      providerLogout,
    });
  const signInWith = (rp: OidcRelyingParty) =>
    new OidcSignIn<State, 'email_missing'>({
      provider: rp,
      cookie,
      finished: async ({ identity, refreshToken }, { next }, response) => {
        if (identity.email === null) {
          throw new OidcSignIn.Failed('email_missing');
        }
        response.cookie('session', identity.subject);

        return `${web}${next ?? '/'}?name=${identity.name}&refresh=${refreshToken !== null}`;
      },
      failed: (...args) => {
        failedWith.push(args.slice(0, 2));

        return `${web}/login?error=${args[0]}`;
      },
    });
  /** Where the browser goes from a path of the API */
  const go = async (path: string, session = http) => {
    const response = await session.request(new URL(path, api).href);

    expect(response.status).toBe(302);

    return response.headers.get('location') ?? '';
  };
  /** The names of the sign-in cookies a browser sends */
  const kept = async (session = http) => {
    const response = await session.request(`${api}/auth/cookies`);

    return ((await response.json()) as string[]).filter(name => name.startsWith(cookie.name));
  };

  beforeAll(async () => {
    app = await bootstrapService(AppModule, { title: 'Test', description: 'Test', defaultPort: 0, env: { PORT: '0' }, application: { logger: false } });
    api = (await app.getUrl()).replace('[::1]', 'localhost');
  });

  afterAll(() => app.close());

  beforeEach(async () => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    failedWith = [];
    http = new HttpSession();
    provider = await TestOidcProvider.listen({ clientId: 'acme', clientSecret: 'only-for-tests', redirectUri: `${api}/auth/callback` });
    signIn = signInWith(relyingParty());
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await provider.close();
  });

  it('signs a person in and carries the state along', async () => {
    const ada = provider.account({ name: 'Ada' });

    expect(await go(provider.approve(await go('/auth/login?next=/projects'), ada))).toBe(`${web}/projects?name=Ada&refresh=true`);
    expect(http.cookie(api, 'session')).toBe(ada.subject);
    expect(await kept()).toEqual([]);
    expect(failedWith).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the sign-in in a sealed cookie only the server reads, on the sign-in path', async () => {
    const response = await http.request(`${api}/auth/login?next=/projects`);
    const header = response.headers.get('set-cookie') ?? '';
    const [name = ''] = await kept();
    const sealed = decodeURIComponent(http.cookie(api, name) ?? '');

    expect(name).toMatch(/^acme_sign_in\.[\w-]{16}$/);
    expect(header).toContain('Max-Age=600; Path=/auth;');
    expect(header).toMatch(/HttpOnly; Secure; SameSite=Lax$/);
    // The relying party's values next to the app's own
    expect(new HmacSeal(deriveKey(cookie.secret, cookie.purpose)).open(sealed)).toEqual({
      state: new URL(response.headers.get('location') ?? '').searchParams.get('state'),
      nonce: expect.any(String),
      codeVerifier: expect.any(String),
      next: '/projects',
    });
  });

  it('adds parameters to the provider\'s sign-in page', async () => {
    expect(new URL(await go('/auth/login?prompt=login')).searchParams.get('prompt')).toBe('login');
    expect(new URL(await go('/auth/login')).searchParams.has('prompt')).toBe(false);
  });

  it('ends with access_denied when the person declines', async () => {
    expect(await go(provider.decline(await go('/auth/login?next=/projects')))).toBe(`${web}/login?error=access_denied`);
    expect(failedWith).toEqual([['access_denied', { next: '/projects' }]]);
  });

  it('ends with expired in another browser, and when the callback comes twice', async () => {
    const callback = provider.approve(await go('/auth/login'), provider.account());

    expect(await go(callback, new HttpSession())).toBe(`${web}/login?error=expired`);
    expect(await go(callback)).toContain(`${web}/?name=`);
    expect(await go(callback)).toBe(`${web}/login?error=expired`);
    expect(failedWith).toEqual([['expired', null], ['expired', null]]);
  });

  it('ends with expired on another state, without reading what else the callback says', async () => {
    await go('/auth/login');
    expect(await go('/auth/callback?error=access_denied&state=forged')).toBe(`${web}/login?error=expired`);

    await go('/auth/login');
    expect(await go('/auth/callback?error=access_denied')).toBe(`${web}/login?error=expired`);

    const url = new URL(provider.approve(await go('/auth/login'), provider.account()));
    url.searchParams.append('state', 'again');
    expect(await go(url.href)).toBe(`${web}/login?error=expired`);
  });

  it('finishes the sign-ins of several tabs, in any order', async () => {
    const [first, second] = [await go('/auth/login?next=/first'), await go('/auth/login?next=/second')];

    expect(await go(provider.approve(first, provider.account({ name: 'Ada' })))).toContain(`${web}/first?name=Ada`);
    expect(await go(provider.approve(second, provider.account({ name: 'Bob' })))).toContain(`${web}/second?name=Bob`);
    expect(failedWith).toEqual([]);
    expect(await kept()).toEqual([]);
  });

  it('leaves the sign-in under way alone on a callback of another state', async () => {
    const callback = provider.approve(await go('/auth/login?next=/projects'), provider.account());

    for (const query of ['state=forged', 'state=', 'state=__proto__', 'state=a%0D%0Ab%3B%20Path%3D%2F', 'state=a&state=b', '']) {
      expect(await go(`/auth/callback?code=x&${query}`)).toBe(`${web}/login?error=expired`);
    }
    expect(await go(callback)).toContain(`${web}/projects?name=`);
  });

  it('drops the oldest sign-ins nobody finished before their cookies fill the request header', async () => {
    const oldest = await go('/auth/login?next=/oldest');
    const page = `/${'x'.repeat(400)}`;
    const sizes: number[] = [];

    for (let tab = 0; tab < 20; tab++) {
      await go(`/auth/login?next=${page}`);
      sizes.push((await kept()).reduce((size, name) => size + name.length + (http.cookie(api, name) ?? '').length + 3, 0));
    }

    const [beforeLast, last] = [await go('/auth/login?next=/before-last'), await go('/auth/login?next=/last')];

    expect(Math.max(...sizes)).toBeLessThanOrEqual(4096);
    expect((await kept()).length).toBeGreaterThan(2);
    expect(await go(provider.approve(oldest, provider.account()))).toBe(`${web}/login?error=expired`);
    expect(await go(provider.approve(beforeLast, provider.account()))).toContain(`${web}/before-last?`);
    expect(await go(provider.approve(last, provider.account()))).toContain(`${web}/last?`);
  });

  it('ends with failed on another error, a missing or a refused code, and logs why', async () => {
    const callback = async (query: string) => go(`/auth/callback?${query}&state=${new URL(await go('/auth/login')).searchParams.get('state')}`);

    expect(await callback('error=server_error')).toBe(`${web}/login?error=failed`);
    expect(warn).toHaveBeenLastCalledWith('Sign-in failed: The provider answered "server_error"');
    expect(await callback('')).toBe(`${web}/login?error=failed`);
    expect(warn).toHaveBeenLastCalledWith('Sign-in failed: The provider answered without a code');
    expect(await callback('code=forged')).toBe(`${web}/login?error=failed`);
    expect(warn).toHaveBeenLastCalledWith(expect.stringContaining('invalid_grant'));
  });

  it('ends with the app\'s own reason', async () => {
    expect(await go(provider.approve(await go('/auth/login'), provider.account({ email: null })))).toBe(`${web}/login?error=email_missing`);
    expect(http.hasCookie(api, 'session')).toBe(false);
    expect(warn).toHaveBeenLastCalledWith('Sign-in failed: email_missing');
  });

  it('ends with failed at once when the provider cannot be reached', async () => {
    provider.available = false;

    expect(await go('/auth/login?next=/projects')).toBe(`${web}/login?error=failed`);
    expect(failedWith).toEqual([['failed', { next: '/projects' }]]);
    expect(await kept()).toEqual([]);
  });

  it('signs out at the provider, which sends the browser back', async () => {
    expect(await go(await go('/auth/logout'))).toBe(`${web}/`);
    expect(provider.signOuts).toEqual([`${web}/`]);
  });

  it('goes home, or where the app says, when the provider cannot sign out', async () => {
    signIn = signInWith(relyingParty(false));
    expect(await go('/auth/logout')).toBe(`${web}/`);

    signIn = signInWith(relyingParty());
    provider.available = false;
    expect(await go(`/auth/logout?unavailable=${encodeURIComponent(`${web}/?error=sign_out_failed`)}`)).toBe(`${web}/?error=sign_out_failed`);
    expect(warn).toHaveBeenLastCalledWith(expect.stringContaining('Sign-out at the provider failed'));
  });

  it('refuses a state with the names the sign-in uses itself', () => {
    const other = null as unknown as OidcSignIn<{ nonce: string }>;
    // @ts-expect-error `nonce` is the sign-in's own
    const start = (response: Response) => other.start(response, { nonce: 'mine' });

    expect(start).toBeTypeOf('function');
  });
});
