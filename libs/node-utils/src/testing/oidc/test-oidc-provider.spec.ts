import { Server } from 'node:net';

import { OidcRelyingParty } from '../../oidc/oidc-relying-party';
import type { OidcRelyingPartyOptions } from '../../oidc/oidc-relying-party-options';

import { TestOidcProvider } from './test-oidc-provider';

const CLIENT = { clientId: 'my app', clientSecret: 'top:secret', redirectUri: 'https://app.example.com/callback?from=idp' };

describe('TestOidcProvider', () => {
  let provider: TestOidcProvider;
  const relyingParty = (options: Partial<OidcRelyingPartyOptions> = {}): OidcRelyingParty =>
    new OidcRelyingParty({
      ...CLIENT,
      issuerUrl: provider.issuer,
      scope: 'openid email profile',
      claims: { email: 'email', name: 'name', trustEmail: false },
      providerLogout: true,
      ...options,
    });
  /** Signs in the way an app does, by its callback's parameters */
  const signIn = async (rp: OidcRelyingParty, account = provider.account()) => {
    const request = rp.newRequest();
    const { searchParams } = new URL(provider.approve(await rp.authorizationUrl(request), account));

    expect(searchParams.get('state')).toBe(request.state);

    return rp.complete(searchParams.get('code') ?? '', request, searchParams.get('iss') ?? undefined);
  };
  const refreshToken = async (rp: OidcRelyingParty, account = provider.account()) => (await signIn(rp, account)).refreshToken ?? '';

  beforeEach(async () => {
    provider = await TestOidcProvider.listen(CLIENT);
  });

  afterEach(() => provider.close());

  describe('sign-in', () => {
    it.each(['client_secret_basic', 'client_secret_post'] as const)('should sign an account in with %s', async clientAuth => {
      const ada = provider.account({ name: 'Ada', email: 'ada@example.com', picture: 'https://example.com/ada.png' });

      expect((await signIn(relyingParty({ clientAuth }), ada)).identity).toEqual({
        issuer: provider.issuer,
        subject: ada.subject,
        name: 'Ada',
        email: 'ada@example.com',
        emailVerified: true,
        picture: 'https://example.com/ada.png',
      });
    });

    it('should make up what an account leaves out, and leave out what is null', async () => {
      const [one, two] = [provider.account(), provider.account({ name: null, email: null })];

      expect(one).not.toEqual(two);
      expect((await signIn(relyingParty(), one)).identity).toMatchObject({ email: one.email, emailVerified: true });
      expect((await signIn(relyingParty(), two)).identity).toMatchObject({ name: null, email: null, emailVerified: false });
    });

    it('should keep the parameters of the redirect URI', async () => {
      const rp = relyingParty();

      expect(provider.approve(await rp.authorizationUrl(rp.newRequest()), provider.account())).toMatch(/^https:\/\/app\.example\.com\/callback\?from=idp&code=/);
    });

    it('should decline', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const { searchParams } = new URL(provider.decline(await rp.authorizationUrl(request)));

      expect(Object.fromEntries(searchParams)).toEqual({ from: 'idp', error: 'access_denied', state: request.state, iss: provider.issuer });
    });

    it.each([
      [{ clientId: 'other' }, 'Unknown client_id'],
      [{ redirectUri: 'https://evil.example.com' }, 'Unknown redirect_uri'],
    ])('should refuse the authorization request of %j', async (options, message) => {
      const rp = relyingParty(options);
      const url = await rp.authorizationUrl(rp.newRequest());

      expect(() => provider.approve(url, provider.account())).toThrow(message);
      expect((await fetch(url)).status).toBe(400);
    });

    it('should let a browser pick the account', async () => {
      const ada = provider.account({ subject: 'a&b', name: '<Ada>' });
      const rp = relyingParty();
      const request = rp.newRequest();
      const url = await rp.authorizationUrl(request);
      const page = await (await fetch(url)).text();
      const [picked, declined] = [...page.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href.replaceAll('&amp;', '&'), url));
      const follow = async (link: URL) => new URL((await fetch(link, { redirect: 'manual' })).headers.get('location') ?? '').searchParams;

      expect(page).toContain('&lt;Ada&gt;');
      expect((await rp.complete((await follow(picked)).get('code') ?? '', request, provider.issuer)).identity.subject).toBe(ada.subject);
      expect((await follow(declined)).get('error')).toBe('access_denied');
    });
  });

  describe('token endpoint', () => {
    it('should accept a code once', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const code = new URL(provider.approve(await rp.authorizationUrl(request), provider.account())).searchParams.get('code') ?? '';

      await rp.complete(code, request, undefined);
      await expect(rp.complete(code, request, undefined)).rejects.toThrow(OidcRelyingParty.Rejected);
    });

    it('should refuse another PKCE verifier', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const code = new URL(provider.approve(await rp.authorizationUrl(request), provider.account())).searchParams.get('code') ?? '';

      await expect(rp.complete(code, { ...request, codeVerifier: 'another' }, undefined)).rejects.toThrow(OidcRelyingParty.Rejected);
    });

    it('should refuse another client secret', async () => {
      await expect(signIn(relyingParty({ clientSecret: 'wrong' }))).rejects.toThrow('(401): invalid_client');
    });

    it('should refuse other grant types', async () => {
      const body = new URLSearchParams({ grant_type: 'password', client_id: CLIENT.clientId, client_secret: CLIENT.clientSecret });
      const response = await fetch(`${provider.issuer}/token`, { method: 'POST', body });

      expect([response.status, await response.json()]).toEqual([400, { error: 'unsupported_grant_type' }]);
    });
  });

  describe('refresh', () => {
    it('should tell the current profile and replace the token', async () => {
      const rp = relyingParty();
      const ada = provider.account({ name: 'Ada' });
      const first = await refreshToken(rp, ada);

      provider.account({ ...ada, name: 'Ada Lovelace' });

      const { profile, refreshToken: second } = await rp.refresh(first, ada.subject);

      expect(profile).toMatchObject({ name: 'Ada Lovelace', email: ada.email });
      expect(provider.refreshes).toBe(1);
      await expect(rp.refresh(first, ada.subject)).rejects.toThrow(OidcRelyingParty.Rejected);
      await expect(rp.refresh(second ?? '', ada.subject)).resolves.toBeDefined();
    });

    it('should refuse the tokens of a forgotten account only', async () => {
      const rp = relyingParty();
      const [ada, grace] = [provider.account(), provider.account()];
      const [adas, graces] = [await refreshToken(rp, ada), await refreshToken(rp, grace)];

      provider.forget(ada);

      await expect(rp.refresh(adas, ada.subject)).rejects.toThrow(OidcRelyingParty.Rejected);
      await expect(rp.refresh(graces, grace.subject)).resolves.toBeDefined();
    });

    it('should refuse a revoked token', async () => {
      const rp = relyingParty();
      const ada = provider.account();
      const token = await refreshToken(rp, ada);

      await rp.revoke(token);

      expect(provider.revoked).toEqual([token]);
      await expect(rp.refresh(token, ada.subject)).rejects.toThrow(OidcRelyingParty.Rejected);
    });

    it('should keep tokens through an outage', async () => {
      const rp = relyingParty();
      const ada = provider.account();
      const token = await refreshToken(rp, ada);

      provider.available = false;

      const failure = await rp.refresh(token, ada.subject).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(OidcRelyingParty.Failure);
      expect(failure).not.toBeInstanceOf(OidcRelyingParty.Rejected);

      provider.available = true;
      await expect(rp.refresh(token, ada.subject)).resolves.toBeDefined();
    });
  });

  describe('sign-out', () => {
    const home = 'https://app.example.com/';
    const signOut = async () => fetch((await relyingParty().endSessionUrl(home)) ?? '', { redirect: 'manual' });

    it('should go back to the app', async () => {
      const response = await signOut();

      expect([response.status, response.headers.get('location')]).toEqual([302, home]);
      expect(provider.signOuts).toEqual([home]);
    });

    it('should stay at the provider when it refuses', async () => {
      provider.refusesSignOut = true;

      expect((await signOut()).status).toBe(400);
      expect(provider.signOuts).toEqual([]);
    });
  });

  it('should listen on 127.0.0.1 unless told otherwise, whatever localhost resolves to', async () => {
    await provider.close();

    // Where it listens is what counts: a request would also pass wherever localhost happens to be 127.0.0.1
    const listen = jest.spyOn(Server.prototype, 'listen');
    provider = await TestOidcProvider.listen(CLIENT);

    const [args] = listen.mock.calls;
    listen.mockRestore();

    expect(args).toEqual([0, '127.0.0.1']);
    expect(new URL(provider.issuer).hostname).toBe('localhost');
    expect((await fetch(`${provider.issuer}/.well-known/openid-configuration`)).status).toBe(200);
  });

  it('should listen where it is told, with the accounts and addresses it is given', async () => {
    const { port } = new URL(provider.issuer);
    await provider.close();
    provider = await TestOidcProvider.listen({ ...CLIENT, port: Number(port), accounts: [{ subject: 'ada' }], postLogoutRedirectUris: ['https://app.example.com/bye'] });

    expect(provider.issuer).toBe(`http://localhost:${port}`);
    expect((await signIn(relyingParty(), provider.account({ subject: 'ada', name: 'Ada' }))).identity).toMatchObject({ subject: 'ada', name: 'Ada' });
    expect((await fetch((await relyingParty().endSessionUrl('https://app.example.com/')) ?? '', { redirect: 'manual' })).status).toBe(400);
    expect((await fetch(`${provider.issuer}/nowhere`)).status).toBe(404);
  });
});
