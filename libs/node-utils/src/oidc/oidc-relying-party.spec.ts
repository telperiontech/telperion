import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from 'jose';
import { BehaviorSubject, NEVER, throwError } from 'rxjs';

import { pkceChallenge } from '../crypto/pkce-challenge';

import { OidcRelyingParty } from './oidc-relying-party';
import type { OidcRelyingPartyOptions } from './oidc-relying-party-options';

const ISSUER = 'https://id.example.com';
const CLIENT_ID = 'my-app';
const CLIENT_SECRET = 'top:secret';

type Handler = (request: Request) => Response | Promise<Response>;

/** An OpenID provider answering through a fake `fetch`: tests replace its endpoints to change its answers. */
class FakeProvider {
  readonly requests: Request[] = [];
  readonly routes = new Map<string, Handler>();
  discovery: Record<string, unknown> = {
    issuer: ISSUER,
    authorization_endpoint: `${ISSUER}/authorize`,
    token_endpoint: `${ISSUER}/token`,
    jwks_uri: `${ISSUER}/jwks`,
    userinfo_endpoint: `${ISSUER}/userinfo`,
    end_session_endpoint: `${ISSUER}/logout`,
    revocation_endpoint: `${ISSUER}/revoke`,
  };

  readonly fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const { origin, pathname } = new URL(request.url);
    const handler = this.routes.get(`${origin}${pathname}`) ?? (() => new Response('not found', { status: 404 }));

    this.requests.push(request.clone());

    return handler(request);
  }) as typeof fetch;

  constructor(readonly keys: { privateKey: CryptoKey; jwk: Record<string, unknown> }) {
    this.routes.set(`${ISSUER}/.well-known/openid-configuration`, () => Response.json(this.discovery));
    this.routes.set(`${ISSUER}/jwks`, () => Response.json({ keys: [this.keys.jwk] }));
  }

  /** An ID token signed with the provider's key */
  idToken(claims: JWTPayload, options: { issuer?: string; audience?: string } = {}): Promise<string> {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience(options.audience ?? CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(this.keys.privateKey);
  }

  /** Answers the token endpoint with `body` */
  token(body: Record<string, unknown>, status = 200): void {
    this.routes.set(`${ISSUER}/token`, () => Response.json(body, { status }));
  }
}

describe('OidcRelyingParty', () => {
  let keys: { privateKey: CryptoKey; jwk: Record<string, unknown> };
  let provider: FakeProvider;
  let logger: { log: jest.Mock; warn: jest.Mock };
  const relyingParty = (options: Partial<OidcRelyingPartyOptions> = {}): OidcRelyingParty =>
    new OidcRelyingParty({
      issuerUrl: `${ISSUER}/`,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      scope: 'openid email profile',
      claims: { email: 'email', name: 'name', trustEmail: false },
      redirectUri: 'https://app.example.com/callback',
      fetch: provider.fetch,
      logger,
      ...options,
    });

  beforeAll(async () => {
    const { privateKey, publicKey } = await generateKeyPair('RS256');

    keys = { privateKey, jwk: { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' } };
  });

  beforeEach(() => {
    provider = new FakeProvider(keys);
    logger = { log: jest.fn(), warn: jest.fn() };
  });

  describe('authorizationUrl', () => {
    it('should ask for a code with PKCE S256, state and nonce', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const url = await rp.authorizationUrl(request);

      expect(`${url.origin}${url.pathname}`).toBe(`${ISSUER}/authorize`);
      expect(Object.fromEntries(url.searchParams)).toEqual({
        response_type: 'code',
        client_id: CLIENT_ID,
        redirect_uri: 'https://app.example.com/callback',
        scope: 'openid email profile',
        state: request.state,
        nonce: request.nonce,
        code_challenge: pkceChallenge(request.codeVerifier),
        code_challenge_method: 'S256',
      });
      expect(logger.log).toHaveBeenCalledWith(`Using OIDC provider ${ISSUER}`);
    });

    it('should add the extra authorization parameters', async () => {
      const rp = relyingParty({ authorizationParams: { response_mode: 'form_post', prompt: 'select_account' } });
      const request = rp.newRequest();
      const url = await rp.authorizationUrl(request);

      expect(url.searchParams.get('response_mode')).toBe('form_post');
      expect(url.searchParams.get('prompt')).toBe('select_account');
      expect(url.searchParams.get('state')).toBe(request.state);
    });

    it('should refuse extra authorization parameters the relying party sets itself', () => {
      expect(() => relyingParty({ authorizationParams: { state: 'mine', nonce: 'mine', prompt: 'login' } })).toThrow(
        new TypeError('authorizationParams cannot set state, nonce: the relying party sets them itself'),
      );
      expect(() => relyingParty({ authorizationParams: { redirect_uri: 'https://evil.example.com/' } })).toThrow(TypeError);
    });

    it('should make fresh random values for every attempt', () => {
      const rp = relyingParty();

      expect(rp.newRequest()).not.toEqual(rp.newRequest());
      expect(rp.newRequest().codeVerifier.length).toBeGreaterThanOrEqual(43);
    });
  });

  describe('discovery', () => {
    it('should fetch the discovery document once', async () => {
      const rp = relyingParty();

      await rp.authorizationUrl(rp.newRequest());
      await rp.authorizationUrl(rp.newRequest());

      expect(provider.requests.filter(request => request.url.endsWith('openid-configuration'))).toHaveLength(1);
    });

    it('should refuse a document of another issuer', async () => {
      provider.discovery = { ...provider.discovery, issuer: 'https://other.example.com' };

      await expect(relyingParty().authorizationUrl(relyingParty().newRequest())).rejects.toThrow(OidcRelyingParty.Failure);
    });

    it('should refuse an incomplete document and retry on the next call', async () => {
      const complete = provider.discovery;
      const rp = relyingParty();

      provider.discovery = { issuer: ISSUER };
      await expect(rp.authorizationUrl(rp.newRequest())).rejects.toThrow('incomplete');

      provider.discovery = complete;
      await expect(rp.authorizationUrl(rp.newRequest())).resolves.toBeInstanceOf(URL);
    });

    it('should name the endpoint a document leaves out', async () => {
      const rp = relyingParty();
      const { token_endpoint: _, ...withoutToken } = provider.discovery;

      provider.discovery = withoutToken;

      const failure = rp.authorizationUrl(rp.newRequest());

      await expect(failure).rejects.toBeInstanceOf(OidcRelyingParty.Failure);
      await expect(failure).rejects.toThrow('incomplete: no token_endpoint');
    });

    it('should complete a document with the configured endpoints, and let them replace the discovered ones', async () => {
      const rp = relyingParty({
        endpoints: {
          authorization: 'https://login.example.com/authorize',
          token: 'https://api.example.com/token',
          jwks: 'https://keys.example.com/jwks',
          endSession: 'https://login.example.com/logout',
        },
        providerLogout: true,
      });
      const request = rp.newRequest();

      provider.discovery = { issuer: ISSUER };
      provider.routes.set('https://keys.example.com/jwks', () => Response.json({ keys: [keys.jwk] }));
      provider.routes.set('https://api.example.com/token', async () =>
        Response.json({ access_token: 'a1', token_type: 'bearer', expires_in: 3600, id_token: await provider.idToken({ sub: 'u1', nonce: request.nonce }) }),
      );

      expect((await rp.authorizationUrl(request)).href).toContain('https://login.example.com/authorize?response_type=code');
      expect((await rp.complete('c1', request, undefined)).identity).toMatchObject({ issuer: ISSUER, subject: 'u1' });
      expect((await rp.endSessionUrl('https://app.example.com/'))?.origin).toBe('https://login.example.com');
      expect(provider.requests.map(request => request.url)).not.toContain(`${ISSUER}/jwks`);
    });

    it('should fail when the provider is unreachable or answers an error', async () => {
      const unreachable = relyingParty({ fetch: () => Promise.reject(new Error('ECONNREFUSED')) });

      await expect(unreachable.authorizationUrl(unreachable.newRequest())).rejects.toThrow('ECONNREFUSED');
      provider.routes.set(`${ISSUER}/.well-known/openid-configuration`, () => new Response('', { status: 503 }));
      await expect(relyingParty().authorizationUrl(relyingParty().newRequest())).rejects.toThrow('answered 503');
    });
  });

  describe('complete', () => {
    it('should exchange the code with client_secret_basic and the verifier, and read the identity', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();

      provider.token({
        id_token: await provider.idToken({ sub: 'u1', nonce: request.nonce, email: ' ada@example.com ', email_verified: true, name: 'Ada', picture: 'https://cdn.example.com/ada.png' }),
        refresh_token: 'r1',
      });

      expect(await rp.complete('c1', request, ISSUER)).toEqual({
        identity: { issuer: ISSUER, subject: 'u1', email: 'ada@example.com', emailVerified: true, name: 'Ada', picture: 'https://cdn.example.com/ada.png' },
        refreshToken: 'r1',
      });

      const tokenRequest = provider.requests.find(request => request.url === `${ISSUER}/token`);

      expect(tokenRequest?.headers.get('authorization')).toBe(`Basic ${Buffer.from('my-app:top%3Asecret').toString('base64')}`);
      expect(Object.fromEntries(new URLSearchParams(await tokenRequest?.text()))).toEqual({
        grant_type: 'authorization_code',
        code: 'c1',
        redirect_uri: 'https://app.example.com/callback',
        code_verifier: request.codeVerifier,
      });
    });

    it('should complete a sign-in at a provider without a discovered token endpoint, with client_secret_post', async () => {
      const { token_endpoint: _, ...withoutToken } = provider.discovery;
      const rp = relyingParty({ endpoints: { token: 'https://api.example.com/token' }, clientAuth: 'client_secret_post' });
      const request = rp.newRequest();

      provider.discovery = withoutToken;
      provider.routes.set('https://api.example.com/token', async () =>
        Response.json({ access_token: 'a1', token_type: 'bearer', expires_in: 3600, id_token: await provider.idToken({ sub: 'u1', nonce: request.nonce, email: 'ada@example.com' }) }),
      );

      expect(await rp.complete('c1', request, undefined)).toEqual({
        identity: { issuer: ISSUER, subject: 'u1', email: 'ada@example.com', emailVerified: false, name: null, picture: null },
        refreshToken: null,
      });

      const tokenRequest = provider.requests.find(request => request.url === 'https://api.example.com/token');

      expect(tokenRequest?.method).toBe('POST');
      expect(tokenRequest?.headers.has('authorization')).toBe(false);
      expect(Object.fromEntries(new URLSearchParams(await tokenRequest?.text()))).toEqual({
        grant_type: 'authorization_code',
        code: 'c1',
        redirect_uri: 'https://app.example.com/callback',
        code_verifier: request.codeVerifier,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      });
    });

    it('should keep every check with configured endpoints and client_secret_post', async () => {
      const rp = relyingParty({ endpoints: { token: `${ISSUER}/token` }, clientAuth: 'client_secret_post' });
      const request = rp.newRequest();

      await expect(rp.complete('c1', request, 'https://other.example.com')).rejects.toThrow('another issuer');

      provider.token({ id_token: await provider.idToken({ sub: 'u1', nonce: 'other' }) });
      await expect(rp.complete('c1', request, undefined)).rejects.toThrow('Nonce mismatch');

      provider.token({ id_token: await provider.idToken({ sub: 'u1', nonce: request.nonce }, { audience: 'other-app' }) });
      await expect(rp.complete('c1', request, undefined)).rejects.toThrow('Invalid ID token');
    });

    it('should refuse a callback of another issuer (RFC 9207)', async () => {
      const rp = relyingParty();

      await expect(rp.complete('c1', rp.newRequest(), 'https://other.example.com')).rejects.toThrow('another issuer');
    });

    it.each([
      ['another nonce', { sub: 'u1', nonce: 'other' }, {}, 'Nonce mismatch'],
      ['no subject', { nonce: 'NONCE' }, {}, 'without subject'],
      ['another audience', { sub: 'u1', nonce: 'NONCE' }, { audience: 'other-app' }, 'Invalid ID token'],
      ['another issuer', { sub: 'u1', nonce: 'NONCE' }, { issuer: 'https://other.example.com' }, 'Invalid ID token'],
    ])('should refuse an ID token with %s', async (_, claims, options, message) => {
      const rp = relyingParty();
      const request = { ...rp.newRequest(), nonce: 'NONCE' };

      provider.token({ id_token: await provider.idToken(claims, options) });

      await expect(rp.complete('c1', request, undefined)).rejects.toThrow(message);
    });

    it.each([
      ['no expiry', {}, 'Invalid ID token'],
      ['the type of an access token', { typ: 'at+jwt', exp: 4102444800 }, 'its type is at+jwt'],
    ])('should refuse an ID token with %s', async (_, { typ, exp }: { typ?: string; exp?: number }, message) => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const token = await new SignJWT({ iss: ISSUER, aud: CLIENT_ID, sub: 'u1', nonce: request.nonce, exp })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1', typ })
        .sign(keys.privateKey);

      provider.token({ id_token: token });

      await expect(rp.complete('c1', request, undefined)).rejects.toThrow(message);
    });

    it('should refuse an ID token signed with another key', async () => {
      const rp = relyingParty();
      const request = rp.newRequest();
      const { privateKey } = await generateKeyPair('RS256');
      const forged = await new SignJWT({ sub: 'u1', nonce: request.nonce })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
        .setIssuer(ISSUER)
        .setAudience(CLIENT_ID)
        .setExpirationTime('5m')
        .sign(privateKey);

      provider.token({ id_token: forged });

      await expect(rp.complete('c1', request, undefined)).rejects.toThrow('Invalid ID token');
    });

    it('should refuse a token response without an ID token, and report token errors', async () => {
      const rp = relyingParty();

      provider.token({ access_token: 'a1' });
      await expect(rp.complete('c1', rp.newRequest(), undefined)).rejects.toThrow('without id_token');

      provider.token({ error: 'invalid_client' }, 401);
      await expect(rp.complete('c1', rp.newRequest(), undefined)).rejects.toThrow('failed (401): invalid_client');
    });
  });

  describe('refresh', () => {
    it('should read the profile from a refreshed ID token, with the next refresh token', async () => {
      provider.token({ id_token: await provider.idToken({ sub: 'u1', email: 'ada@example.com', name: 'Ada' }), refresh_token: 'r2' });

      expect(await relyingParty().refresh('r1', 'u1')).toEqual({
        profile: { email: 'ada@example.com', emailVerified: false, name: 'Ada', picture: null },
        refreshToken: 'r2',
      });
    });

    it('should send the client in the body with client_secret_post', async () => {
      provider.token({});
      await relyingParty({ clientAuth: 'client_secret_post' }).refresh('r1', 'u1');

      const request = provider.requests.find(request => request.url === `${ISSUER}/token`);

      expect(request?.headers.has('authorization')).toBe(false);
      expect(Object.fromEntries(new URLSearchParams(await request?.text()))).toEqual({
        grant_type: 'refresh_token',
        refresh_token: 'r1',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      });
    });

    it('should refuse a refreshed ID token of another subject', async () => {
      provider.token({ id_token: await provider.idToken({ sub: 'u2' }) });

      await expect(relyingParty().refresh('r1', 'u1')).rejects.toThrow('another subject');
    });

    it('should read userinfo when the provider sends no ID token', async () => {
      provider.token({ access_token: 'a1' });
      provider.routes.set(`${ISSUER}/userinfo`, request =>
        request.headers.get('authorization') === 'Bearer a1'
          ? Response.json({ sub: 'u1', email: 'ada@example.com', email_verified: true })
          : new Response('', { status: 401 }),
      );

      expect(await relyingParty().refresh('r1', 'u1')).toEqual({
        profile: { email: 'ada@example.com', emailVerified: true, name: null, picture: null },
        refreshToken: null,
      });
      await expect(relyingParty().refresh('r1', 'u2')).rejects.toThrow('Userinfo is for another subject');
    });

    it('should answer no profile without an ID token or userinfo', async () => {
      provider.token({});

      expect(await relyingParty().refresh('r1', 'u1')).toEqual({ profile: null, refreshToken: null });
    });

    it('should tell a refused refresh token apart from other failures', async () => {
      provider.token({ error: 'invalid_grant' }, 400);
      await expect(relyingParty().refresh('r1', 'u1')).rejects.toBeInstanceOf(OidcRelyingParty.Rejected);

      provider.token({ error: 'server_error' }, 500);

      const failure = relyingParty().refresh('r1', 'u1');

      await expect(failure).rejects.toBeInstanceOf(OidcRelyingParty.Failure);
      await expect(failure).rejects.not.toBeInstanceOf(OidcRelyingParty.Rejected);
    });
  });

  describe('clientSecret', () => {
    const basic = (secret: string): string => `Basic ${Buffer.from(`${CLIENT_ID}:${encodeURIComponent(secret)}`).toString('base64')}`;
    const tokenAuthorizations = (): (string | null)[] =>
      provider.requests.filter(request => request.url === `${ISSUER}/token`).map(request => request.headers.get('authorization'));

    it('should call a secret function for every request', async () => {
      const secrets = ['s1', 's2'];
      const rp = relyingParty({ clientSecret: async () => secrets.shift() ?? 'none' });

      provider.token({});
      await rp.refresh('r1', 'u1');
      await rp.refresh('r1', 'u1');

      expect(tokenAuthorizations()).toEqual([basic('s1'), basic('s2')]);
    });

    it('should take the current value of a secret stream for every request, revocation included', async () => {
      const secret = new BehaviorSubject('s1');
      const rp = relyingParty({ clientSecret: secret, clientAuth: 'client_secret_post' });

      provider.token({});
      provider.routes.set(`${ISSUER}/revoke`, () => new Response(''));
      await rp.refresh('r1', 'u1');
      secret.next('s2');
      await rp.revoke('r1');

      const bodies = await Promise.all(provider.requests.filter(request => request.method === 'POST').map(async request => new URLSearchParams(await request.text())));

      expect(bodies.map(body => body.get('client_secret'))).toEqual(['s1', 's2']);
    });

    it('should fail as a Failure when the secret fails, and log it on revocation', async () => {
      const rp = relyingParty({ clientSecret: throwError(() => new Error('key unreadable')) });

      provider.token({});
      provider.routes.set(`${ISSUER}/revoke`, () => new Response(''));
      await expect(rp.refresh('r1', 'u1')).rejects.toThrow(new OidcRelyingParty.Failure('Client secret unavailable: key unreadable'));
      await rp.revoke('r1');

      expect(logger.warn).toHaveBeenCalledWith('Token revocation failed: Client secret unavailable: key unreadable');
      expect(provider.requests.some(request => request.method === 'POST')).toBe(false);
    });

    it('should give up on a secret that does not come within the request timeout', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

      try {
        const rp = relyingParty({ clientSecret: NEVER });
        const refresh = expect(rp.refresh('r1', 'u1')).rejects.toThrow('Client secret unavailable: Timeout has occurred');

        provider.token({});
        await jest.advanceTimersByTimeAsync(10_000);
        await refresh;
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('endSessionUrl', () => {
    it('should offer the provider logout when turned on', async () => {
      const url = await relyingParty({ providerLogout: true }).endSessionUrl('https://app.example.com/');

      expect(url?.href).toBe(`${ISSUER}/logout?client_id=my-app&post_logout_redirect_uri=https%3A%2F%2Fapp.example.com%2F`);
    });

    it('should answer null when turned off or unsupported', async () => {
      expect(await relyingParty().endSessionUrl('https://app.example.com/')).toBeNull();

      provider.discovery = { ...provider.discovery, end_session_endpoint: undefined };
      expect(await relyingParty({ providerLogout: true }).endSessionUrl('https://app.example.com/')).toBeNull();
    });
  });

  describe('revoke', () => {
    it('should revoke the refresh token with client_secret_basic', async () => {
      provider.routes.set(`${ISSUER}/revoke`, () => new Response(''));
      await relyingParty().revoke('r1');

      const request = provider.requests.find(request => request.url === `${ISSUER}/revoke`);

      expect(request?.headers.get('authorization')).toBe(`Basic ${Buffer.from('my-app:top%3Asecret').toString('base64')}`);
      expect(Object.fromEntries(new URLSearchParams(await request?.text()))).toEqual({ token: 'r1', token_type_hint: 'refresh_token' });
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('should revoke with the client in the body with client_secret_post', async () => {
      provider.routes.set(`${ISSUER}/revoke`, () => new Response(''));
      await relyingParty({ clientAuth: 'client_secret_post' }).revoke('r1');

      const request = provider.requests.find(request => request.url === `${ISSUER}/revoke`);

      expect(request?.headers.has('authorization')).toBe(false);
      expect(Object.fromEntries(new URLSearchParams(await request?.text()))).toEqual({
        token: 'r1',
        token_type_hint: 'refresh_token',
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      });
    });

    it('should log failures instead of throwing', async () => {
      provider.routes.set(`${ISSUER}/revoke`, () => new Response('', { status: 400 }));
      await expect(relyingParty().revoke('r1')).resolves.toBeUndefined();
      expect(logger.warn).toHaveBeenCalledWith('Token revocation answered 400');

      await expect(relyingParty({ fetch: () => Promise.reject(new Error('down')) }).revoke('r1')).resolves.toBeUndefined();
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Token revocation failed'));
    });

    it('should skip providers without a revocation endpoint', async () => {
      provider.discovery = { ...provider.discovery, revocation_endpoint: 'not a url' };
      await relyingParty().revoke('r1');

      expect(provider.requests.some(request => request.url.includes('revoke'))).toBe(false);
    });
  });

  describe('profileFromClaims', () => {
    const mapping = { email: 'upn', name: 'name', trustEmail: true };

    it('should trust a missing email_verified only for trusted providers, never an explicit false', () => {
      expect(OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com' }, mapping).emailVerified).toBe(true);
      expect(OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com', email_verified: false }, mapping).emailVerified).toBe(false);
      expect(OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com' }, { ...mapping, trustEmail: false }).emailVerified).toBe(false);
    });

    it('should read email_verified given as a string', () => {
      const verified = (value: unknown, trustEmail: boolean): boolean =>
        OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com', email_verified: value }, { ...mapping, trustEmail }).emailVerified;

      expect([true, 'true', false, 'false'].map(value => verified(value, false))).toEqual([true, true, false, false]);
      expect([true, 'true', false, 'false'].map(value => verified(value, true))).toEqual([true, true, false, false]);
    });

    it('should count any other email_verified as unverified, even for trusted providers', () => {
      const values = ['TRUE', 'yes', '1', 1, {}, ''];

      expect(values.map(email_verified => OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com', email_verified }, mapping).emailVerified)).toEqual(
        values.map(() => false),
      );
      expect(OidcRelyingParty.profileFromClaims({ upn: 'ada@example.com', email_verified: null }, mapping).emailVerified).toBe(true);
    });

    it('should ignore values that are no email, and trim and cap names', () => {
      expect(OidcRelyingParty.profileFromClaims({ upn: 'ada', name: `  ${'x'.repeat(300)} ` }, mapping)).toEqual({
        email: null,
        emailVerified: false,
        name: 'x'.repeat(200),
        picture: null,
      });
      expect(OidcRelyingParty.profileFromClaims({ name: '   ' }, mapping).name).toBeNull();
    });

    it('should read the photo from the standard picture claim, or the mapped one', () => {
      const claims = { photo: 'https://cdn.example.com/a.png', picture: ' https://cdn.example.com/b.png ' };

      expect(OidcRelyingParty.profileFromClaims(claims, mapping).picture).toBe('https://cdn.example.com/b.png');
      expect(OidcRelyingParty.profileFromClaims(claims, { ...mapping, picture: 'photo' }).picture).toBe('https://cdn.example.com/a.png');
      expect(OidcRelyingParty.profileFromClaims({}, mapping).picture).toBeNull();
    });

    it('should take only https photo URLs of at most 2048 characters', () => {
      const rejected = ['http://cdn.example.com/a.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', '/a.png', 42, `https://cdn.example.com/${'x'.repeat(2048)}`];

      expect(rejected.map(picture => OidcRelyingParty.profileFromClaims({ picture }, mapping).picture)).toEqual(rejected.map(() => null));
    });
  });
});
