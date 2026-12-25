import { once } from 'node:events';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

import { exportJWK, generateKeyPair, type JWK, SignJWT } from 'jose';

import { pkceChallenge } from '../../crypto/pkce-challenge';
import { randomToken } from '../../crypto/random-token';

import { LOGIN_AS, signInPage } from './sign-in-page';
import type { TestOidcAccount, TestOidcProviderOptions } from './test-oidc-provider-options';

/** What a code or a refresh token stands for, and what the request that spends it must prove */
interface Grant {
  readonly subject: string;
  readonly nonce: string | null;
  readonly challenge: string | null;
  readonly redirectUri: string | null;
}

/** One response */
interface Answer {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/** The provider's signing key */
interface SigningKey {
  readonly privateKey: CryptoKey;
  readonly jwk: JWK;
}

type Route = (params: URLSearchParams, request: IncomingMessage) => Answer | Promise<Answer>;

/**
 * An OpenID Connect provider on this machine (`http://localhost:<port>`) for the system under test to sign people in
 * with: discovery, JWKS, the authorization code flow, refresh, revocation and sign-out. It checks what a strict provider
 * checks of its client (id, secret, redirect URI, PKCE), codes and refresh tokens work once, and every refresh gives the
 * next token.
 *
 * Tests sign in without a browser ({@link approve}); a browser gets a page to pick an account from. Anyone signs in as
 * anyone, so it is for tests and development only, never for production.
 *
 * ```typescript
 * import { TestOidcProvider } from '@telperion/node-utils/testing/oidc';
 *
 * const provider = await TestOidcProvider.listen({ clientId: 'my-app', clientSecret: 'only-for-tests', redirectUri: `${api}/auth/callback` });
 * const ada = provider.account({ name: 'Ada' });
 *
 * const login = await http.request(`${api}/auth/login`);
 * await http.request(provider.approve(login.headers.get('location')!, ada)); // Ada is signed in
 *
 * provider.account({ ...ada, name: 'Ada Lovelace' }); // the next refresh tells the new name
 * provider.forget(ada); // the next refresh is refused
 * provider.available = false; // an outage
 * await provider.close();
 * ```
 *
 * Requires `jose` in your project.
 */
export class TestOidcProvider {
  /**
   * The signing key's id
   */
  static readonly #KEY_ID = 'test';

  /**
   * The address to listen on unless the options say otherwise. Not `localhost`: without IPv6, e.g. in a container, a
   * server may resolve it to `::1` while its clients only try `127.0.0.1`
   */
  static readonly #HOST = '127.0.0.1';

  /**
   * Whether the provider works; while `false` it answers every request with 503
   */
  available = true;

  /**
   * Whether a sign-out ends on a page of the provider instead of going back, as for an address it does not know
   */
  refusesSignOut = false;

  /**
   * How many refresh tokens were exchanged
   */
  refreshes = 0;

  /**
   * The tokens the client revoked, in order
   */
  readonly revoked: string[] = [];

  /**
   * Where each sign-out went back to, in order
   */
  readonly signOuts: string[] = [];

  /**
   * The issuer identifier, `http://localhost:<port>`
   */
  readonly issuer: string;

  readonly #options: TestOidcProviderOptions;
  readonly #key: SigningKey;
  readonly #server: Server;
  readonly #accounts = new Map<string, TestOidcAccount>();
  readonly #codes = new Map<string, Grant>();
  readonly #refreshTokens = new Map<string, Grant>();

  /**
   * The tokens each grant type spends, and the parameter that holds one
   */
  readonly #grants = new Map([
    ['authorization_code', { param: 'code', held: this.#codes }],
    ['refresh_token', { param: 'refresh_token', held: this.#refreshTokens }],
  ]);

  readonly #routes: ReadonlyMap<string, Route> = new Map<string, Route>([
    ['GET /.well-known/openid-configuration', () => TestOidcProvider.#json(200, this.#discovery())],
    ['GET /jwks', () => TestOidcProvider.#json(200, { keys: [this.#key.jwk] })],
    ['GET /authorize', params => this.#authorize(params)],
    ['POST /token', (params, request) => this.#asClient(params, request, () => this.#token(params))],
    ['POST /revoke', (params, request) => this.#asClient(params, request, () => this.#revoke(params.get('token') ?? ''))],
    ['GET /logout', params => this.#logout(params)],
  ]);

  private constructor(server: Server, key: SigningKey, options: TestOidcProviderOptions) {
    this.#server = server;
    this.#key = key;
    this.#options = options;
    this.issuer = `http://localhost:${(server.address() as AddressInfo).port}`;
    options.accounts?.forEach(account => this.account(account));
    server.on('request', (request: IncomingMessage, response: ServerResponse) =>
      this.#answer(request)
        .catch((error: unknown) => TestOidcProvider.#json(500, { error: 'server_error', error_description: String(error) }))
        .then(({ status, headers, body }) => response.writeHead(status, headers).end(body)),
    );
  }

  /**
   * Starts a provider
   *
   * @param options The client it knows, and where it listens
   */
  static async listen(options: TestOidcProviderOptions): Promise<TestOidcProvider> {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: TestOidcProvider.#KEY_ID, alg: 'RS256', use: 'sig' };
    const server = createServer().listen(options.port ?? 0, options.host ?? TestOidcProvider.#HOST);

    await once(server, 'listening');

    return new TestOidcProvider(server, { privateKey, jwk }, options);
  }

  /**
   * Adds an account, or replaces the one with the same subject: the provider tells the new profile from then on, at the
   * next refresh too
   *
   * @param account What matters to the test; the rest is made up, with a subject and a verified email of its own
   */
  account(account: Partial<TestOidcAccount> = {}): TestOidcAccount {
    const complete = { subject: randomToken(8), name: 'Somebody', email: `${randomToken(8).toLowerCase()}@example.com`, emailVerified: true, picture: null, ...account };

    this.#accounts.set(complete.subject, complete);

    return complete;
  }

  /**
   * Signs a person in on the page the client sent them to
   *
   * @param authorizationUrl Where the client sent the browser
   * @param account Who signs in, from {@link account}
   * @returns Where the browser goes next: the client's callback, with a code
   * @throws {Error} When the provider would not show its sign-in page: another client or redirect URI
   */
  approve(authorizationUrl: string | URL, account: TestOidcAccount): string {
    return this.#callback(new URL(authorizationUrl).searchParams, account.subject);
  }

  /**
   * Has the person decline on the page the client sent them to
   *
   * @param authorizationUrl Where the client sent the browser
   * @returns Where the browser goes next: the client's callback, with `error=access_denied`
   * @throws {Error} When the provider would not show its sign-in page: another client or redirect URI
   */
  decline(authorizationUrl: string | URL): string {
    return this.#callback(new URL(authorizationUrl).searchParams, '');
  }

  /**
   * Ends what the client holds of an account, as when it is deleted or signed out everywhere: its refresh tokens are
   * refused with `invalid_grant`
   *
   * @param account The account, from {@link account}
   */
  forget({ subject }: TestOidcAccount): void {
    [...this.#refreshTokens].filter(([, grant]) => grant.subject === subject).forEach(([token]) => this.#refreshTokens.delete(token));
  }

  /**
   * Stops the provider: closes its connections and its port; resolves once the server has closed
   */
  close(): Promise<void> {
    const closed = once(this.#server, 'close').then(() => undefined);

    this.#server.close();
    this.#server.closeAllConnections();

    return closed;
  }

  async #answer(request: IncomingMessage): Promise<Answer> {
    const { pathname, searchParams } = new URL(request.url ?? '/', this.issuer);
    const params = new URLSearchParams([...searchParams, ...new URLSearchParams(await text(request))]);
    const route = this.#routes.get(`${request.method} ${pathname}`) ?? (() => TestOidcProvider.#json(404, { error: 'not_found' }));

    return this.available ? route(params, request) : TestOidcProvider.#json(503, { error: 'temporarily_unavailable' });
  }

  #discovery(): object {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/authorize`,
      token_endpoint: `${this.issuer}/token`,
      jwks_uri: `${this.issuer}/jwks`,
      revocation_endpoint: `${this.issuer}/revoke`,
      end_session_endpoint: `${this.issuer}/logout`,
      response_types_supported: ['code'],
      grant_types_supported: [...this.#grants.keys()],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
      code_challenge_methods_supported: ['S256'],
    };
  }

  /**
   * The page to pick an account on, or, once one is picked, the way back to the client
   */
  #authorize(params: URLSearchParams): Answer {
    const refusal = this.#refusal(params);
    const subject = params.get(LOGIN_AS);

    if (refusal) {
      return TestOidcProvider.#page(400, refusal);
    }

    return subject === null ? TestOidcProvider.#html(200, signInPage(params, [...this.#accounts.values()])) : TestOidcProvider.#redirect(this.#callback(params, subject));
  }

  /**
   * What is wrong with an authorization request so that the browser must not go back to the client
   */
  #refusal(params: URLSearchParams): string | undefined {
    const expected = { client_id: this.#options.clientId, redirect_uri: this.#options.redirectUri };

    return Object.entries(expected)
      .filter(([name, value]) => params.get(name) !== value)
      .map(([name]) => `Unknown ${name}`)
      .at(0);
  }

  /**
   * The client's callback: with a new code for the account, or without one (declined, no such account) with an error
   */
  #callback(params: URLSearchParams, subject: string): string {
    const refusal = this.#refusal(params);

    if (refusal) {
      throw new Error(refusal);
    }

    const url = new URL(this.#options.redirectUri);
    const grant = { subject, nonce: params.get('nonce'), challenge: params.get('code_challenge'), redirectUri: this.#options.redirectUri };
    const outcome = this.#accounts.has(subject) ? { code: TestOidcProvider.#issue(this.#codes, grant) } : { error: 'access_denied' };

    Object.entries({ ...outcome, state: params.get('state') ?? '', iss: this.issuer }).forEach(([name, value]) => url.searchParams.set(name, value));

    return url.href;
  }

  /**
   * The answer to a request only the client may make: 401 without its credentials, in the header or the body
   */
  #asClient(params: URLSearchParams, { headers }: IncomingMessage, answer: () => Answer | Promise<Answer>): Answer | Promise<Answer> {
    const { clientId, clientSecret } = this.#options;
    const basic = `Basic ${Buffer.from(`${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`).toString('base64')}`;
    const posted = params.get('client_id') === clientId && params.get('client_secret') === clientSecret;

    return headers.authorization === basic || posted ? answer() : TestOidcProvider.#json(401, { error: 'invalid_client' });
  }

  async #token(params: URLSearchParams): Promise<Answer> {
    const type = params.get('grant_type') ?? '';
    const { param = '', held = new Map<string, Grant>() } = this.#grants.get(type) ?? {};
    const token = params.get(param) ?? '';
    const grant = held.get(token);
    const account = this.#accounts.get(grant?.subject ?? '');

    // Codes and refresh tokens work once, whatever comes of it
    held.delete(token);

    if (!grant || !account || !TestOidcProvider.#proven(grant, params)) {
      return TestOidcProvider.#json(400, { error: this.#grants.has(type) ? 'invalid_grant' : 'unsupported_grant_type' });
    }

    this.refreshes += Number(type === 'refresh_token');

    return TestOidcProvider.#json(200, {
      token_type: 'Bearer',
      expires_in: 300,
      access_token: randomToken(),
      refresh_token: TestOidcProvider.#issue(this.#refreshTokens, { subject: account.subject, nonce: null, challenge: null, redirectUri: null }),
      id_token: await this.#idToken(account, grant.nonce),
    });
  }

  #idToken({ subject, name, email, emailVerified, picture }: TestOidcAccount, nonce: string | null): Promise<string> {
    const claims = { name, email, email_verified: email === null ? null : emailVerified, picture, nonce };

    return new SignJWT(Object.fromEntries(Object.entries(claims).filter(([, value]) => value !== null)))
      .setProtectedHeader({ alg: 'RS256', kid: TestOidcProvider.#KEY_ID })
      .setIssuer(this.issuer)
      .setAudience(this.#options.clientId)
      .setSubject(subject)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(this.#key.privateKey);
  }

  #revoke(token: string): Answer {
    this.revoked.push(token);
    this.#refreshTokens.delete(token);

    return TestOidcProvider.#json(200, {});
  }

  #logout(params: URLSearchParams): Answer {
    const { clientId, postLogoutRedirectUris } = this.#options;
    const back = params.get('post_logout_redirect_uri') ?? '';
    const known = !this.refusesSignOut && params.get('client_id') === clientId && URL.canParse(back) && (postLogoutRedirectUris?.includes(back) ?? true);

    this.signOuts.push(...(known ? [back] : []));

    return known ? TestOidcProvider.#redirect(back) : TestOidcProvider.#page(400, 'Unknown client_id or post_logout_redirect_uri');
  }

  /**
   * Whether the request that spends a grant comes from whoever it was given to: the redirect URI and the PKCE verifier
   * of a code; a refresh token has neither
   */
  static #proven({ redirectUri, challenge }: Grant, params: URLSearchParams): boolean {
    const verifier = params.get('code_verifier');

    return params.get('redirect_uri') === redirectUri && (verifier === null ? null : pkceChallenge(verifier)) === challenge;
  }

  /**
   * A new token that stands for the grant
   */
  static #issue(held: Map<string, Grant>, grant: Grant): string {
    const token = randomToken();

    held.set(token, grant);

    return token;
  }

  static #json(status: number, body: object): Answer {
    return { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) };
  }

  static #html(status: number, body: string): Answer {
    return { status, headers: { 'content-type': 'text/html; charset=utf-8' }, body };
  }

  static #page(status: number, title: string): Answer {
    return TestOidcProvider.#html(status, `<!doctype html><html lang="en"><title>${title}</title><h1>${title}</h1></html>`);
  }

  static #redirect(location: string): Answer {
    return { status: 302, headers: { location }, body: '' };
  }
}
