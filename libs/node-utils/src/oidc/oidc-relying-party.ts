import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { seconds } from '@telperion/js-utils/time/seconds';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import { deferMaybeAsync } from '@telperion/rx-utils/defer-maybe-async';
import { createRemoteJWKSet, customFetch, type JWTPayload, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { firstValueFrom, map, type Observable, timeout } from 'rxjs';

import { pkceChallenge } from '../crypto/pkce-challenge';
import { randomToken } from '../crypto/random-token';

import type {
  ClaimMapping,
  OidcClientAuth,
  OidcClientSecret,
  OidcControlledAuthorizationParam,
  OidcEndpoints,
  OidcLogger,
  OidcProfile,
  OidcRefresh,
  OidcRelyingPartyOptions,
  OidcRequest,
  OidcSignIn,
} from './oidc-relying-party-options';

/** The parts of the provider's discovery document the relying party uses */
interface ProviderMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  end_session_endpoint?: string;
  revocation_endpoint?: string;
}

/** How a request proves who the client is: the headers and the form parameters that carry its credentials */
interface ClientCredentials {
  headers: Record<string, string>;
  params: Record<string, string>;
}

/** The provider's metadata and its keys */
interface Provider {
  metadata: ProviderMetadata;
  keys: JWTVerifyGetKey;
}

/**
 * A minimal OpenID Connect relying party for any standard provider: the authorization code flow with PKCE (`S256`),
 * `state` and `nonce`, `client_secret_basic` or `client_secret_post`, ID token verification against the provider's
 * JWKS (`iss`, `aud`, `nonce`, RS256 / ES256 / PS256), refresh with userinfo, token revocation (RFC 7009),
 * RP-initiated logout and the issuer check of RFC 9207. The discovery document is fetched on first use and cached; a
 * failed fetch is retried on the next call. `endpoints` completes or replaces what that document says, for a provider
 * whose document leaves an endpoint out. The client secret may renew (a function or an Observable, e.g.
 * {@link ClientSecretJwt.renewed}), and `authorizationParams` adds parameters to the authorization URL (e.g.
 * `response_mode=form_post`).
 *
 * Needs `jose` 6 and `rxjs` 7 (optional peer dependencies).
 *
 * ```typescript
 * import { OidcRelyingParty } from '@telperion/node-utils/oidc';
 *
 * const rp = new OidcRelyingParty({
 *   issuerUrl: 'https://id.example.com',
 *   clientId: 'my-app',
 *   clientSecret: process.env.OIDC_CLIENT_SECRET,
 *   scope: 'openid email profile',
 *   claims: { email: 'email', name: 'name', trustEmail: false },
 *   redirectUri: 'https://app.example.com/auth/callback',
 * });
 *
 * // sign-in: keep `request` (e.g. in a sealed cookie) and redirect
 * const request = rp.newRequest();
 * res.redirect((await rp.authorizationUrl(request)).href);
 *
 * // callback: after checking `state` against the kept request
 * const { identity, refreshToken } = await rp.complete(query.code, request, query.iss);
 * ```
 */
export class OidcRelyingParty {
  /** Thrown when the provider's answer can't be trusted or used, or it can't be reached */
  static readonly Failure = class OidcFailure extends Error {};

  /** The provider refused a refresh token (`invalid_grant`): the account or its grant is gone at the provider */
  static readonly Rejected = class OidcRejected extends this.Failure {};

  static readonly #ALGORITHMS = ['RS256', 'ES256', 'PS256'];
  static readonly #TIMEOUT = seconds(10);
  static readonly #EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  static readonly #SILENT: OidcLogger = { log: () => undefined, warn: () => undefined };

  /**
   * Whether each `email_verified` value means verified, given whether the provider's emails are trusted: `true` or
   * `false`, as a boolean or a string (Apple sends strings), say it themselves; a missing claim leaves it to the trust.
   * Any other value is not in the map and counts as unverified.
   */
  static readonly #EMAIL_VERIFIED = new Map<unknown, (trusted: boolean) => boolean>([
    [true, () => true],
    ['true', () => true],
    [false, () => false],
    ['false', () => false],
    [undefined, trusted => trusted],
    [null, trusted => trusted],
  ]);

  static readonly #UNREADABLE = (): boolean => false;

  /** The authorization URL's parameters the relying party sets itself */
  static readonly #CONTROLLED_PARAMS = new Set<string>([
    'response_type',
    'client_id',
    'redirect_uri',
    'scope',
    'state',
    'nonce',
    'code_challenge',
    'code_challenge_method',
  ] satisfies OidcControlledAuthorizationParam[]);

  /** The discovery document's name for each endpoint of the `endpoints` option */
  static readonly #ENDPOINTS: Record<keyof OidcEndpoints, keyof ProviderMetadata> = {
    authorization: 'authorization_endpoint',
    token: 'token_endpoint',
    jwks: 'jwks_uri',
    userinfo: 'userinfo_endpoint',
    endSession: 'end_session_endpoint',
    revocation: 'revocation_endpoint',
  };

  /** What the relying party can't work without */
  static readonly #REQUIRED = ['issuer', 'authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const satisfies (keyof ProviderMetadata)[];

  /** Where each client authentication method puts the client's credentials */
  static readonly #CLIENT_AUTH: Record<OidcClientAuth, (clientId: string, clientSecret: string) => ClientCredentials> = {
    client_secret_basic: (clientId, clientSecret) => ({
      headers: { Authorization: `Basic ${Buffer.from(`${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`).toString('base64')}` },
      params: {},
    }),
    client_secret_post: (clientId, clientSecret) => ({ headers: {}, params: { client_id: clientId, client_secret: clientSecret } }),
  };

  readonly #options: OidcRelyingPartyOptions;
  readonly #fetch: typeof fetch;
  readonly #logger: OidcLogger;
  /** The client's credentials, with the current secret: read once for every request that authenticates the client */
  readonly #credentials: Observable<ClientCredentials>;
  #provider: Promise<Provider> | null = null;

  constructor(options: OidcRelyingPartyOptions) {
    this.#options = { ...options, issuerUrl: withoutTrailingSlash(options.issuerUrl) };
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.#logger = options.logger ?? OidcRelyingParty.#SILENT;
    this.#credentials = OidcRelyingParty.#secrets(options.clientSecret).pipe(
      map(secret => OidcRelyingParty.#CLIENT_AUTH[options.clientAuth ?? 'client_secret_basic'](options.clientId, secret)),
    );

    const overridden = Object.keys(options.authorizationParams ?? {}).filter(name => OidcRelyingParty.#CONTROLLED_PARAMS.has(name));

    if (overridden.length > 0) {
      throw new TypeError(`authorizationParams cannot set ${overridden.join(', ')}: the relying party sets them itself`);
    }
  }

  /** New random values for one sign-in attempt */
  newRequest(): OidcRequest {
    return { state: randomToken(), nonce: randomToken(), codeVerifier: randomToken(48) };
  }

  /**
   * The provider URL to send the browser to
   *
   * @param request The values of this sign-in attempt, from {@link newRequest}
   */
  async authorizationUrl(request: OidcRequest): Promise<URL> {
    const { metadata } = await this.#discover();
    const url = new URL(metadata.authorization_endpoint);

    url.search = new URLSearchParams({
      ...this.#options.authorizationParams,
      response_type: 'code',
      client_id: this.#options.clientId,
      redirect_uri: this.#options.redirectUri,
      scope: this.#options.scope,
      state: request.state,
      nonce: request.nonce,
      code_challenge: pkceChallenge(request.codeVerifier),
      code_challenge_method: 'S256',
    }).toString();

    return url;
  }

  /**
   * Exchanges the callback's code and verifies the ID token. Check the callback's `state` against the request first.
   *
   * @param code The callback's `code`
   * @param request The values of this sign-in attempt
   * @param issuerParam The callback's `iss`, if the provider sent one (RFC 9207)
   * @throws OidcRelyingParty.Failure when the answer can't be trusted or the provider can't be reached
   */
  async complete(code: string, request: OidcRequest, issuerParam: string | undefined): Promise<OidcSignIn> {
    const { metadata, keys } = await this.#discover();

    // RFC 9207: when the provider says who answered, it has to be the provider we asked.
    if (issuerParam !== undefined && issuerParam !== metadata.issuer) {
      throw new OidcRelyingParty.Failure('Callback came from another issuer');
    }

    const body = await this.#tokenRequest(metadata, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.#options.redirectUri,
      code_verifier: request.codeVerifier,
    });

    if (typeof body['id_token'] !== 'string') {
      throw new OidcRelyingParty.Failure('Token response without id_token');
    }

    const payload = await this.#verifyIdToken(body['id_token'], metadata, keys);

    if (payload['nonce'] !== request.nonce) {
      throw new OidcRelyingParty.Failure('Nonce mismatch');
    }

    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new OidcRelyingParty.Failure('ID token without subject');
    }

    return {
      identity: { issuer: metadata.issuer, subject: payload.sub, ...OidcRelyingParty.profileFromClaims(payload, this.#options.claims) },
      refreshToken: OidcRelyingParty.#stringOrNull(body['refresh_token']),
    };
  }

  /**
   * Uses a provider refresh token to check that the account is still there and to re-read its profile: from the new
   * ID token if the provider sends one, otherwise from userinfo.
   *
   * @param refreshToken The provider's refresh token
   * @param subject The account's `sub`: the refreshed profile must be the same account's
   * @throws OidcRelyingParty.Rejected when the provider refuses the token (`invalid_grant`)
   * @throws OidcRelyingParty.Failure when the provider can't be reached or answers something unusable
   */
  async refresh(refreshToken: string, subject: string): Promise<OidcRefresh> {
    const { metadata, keys } = await this.#discover();
    const body = await this.#tokenRequest(metadata, { grant_type: 'refresh_token', refresh_token: refreshToken });
    const next = OidcRelyingParty.#stringOrNull(body['refresh_token']);

    if (typeof body['id_token'] === 'string') {
      const payload = await this.#verifyIdToken(body['id_token'], metadata, keys);

      if (payload.sub !== subject) {
        throw new OidcRelyingParty.Failure('Refreshed ID token is for another subject');
      }

      return { profile: OidcRelyingParty.profileFromClaims(payload, this.#options.claims), refreshToken: next };
    }

    const accessToken = OidcRelyingParty.#stringOrNull(body['access_token']);

    if (!metadata.userinfo_endpoint || !accessToken) {
      return { profile: null, refreshToken: next };
    }

    const claims = await this.#userinfo(metadata.userinfo_endpoint, accessToken);

    if (claims['sub'] !== subject) {
      throw new OidcRelyingParty.Failure('Userinfo is for another subject');
    }

    return { profile: OidcRelyingParty.profileFromClaims(claims, this.#options.claims), refreshToken: next };
  }

  /**
   * Where to send the browser to end the session at the provider too (OIDC RP-Initiated Logout), or `null` when the
   * provider has no `end_session_endpoint` or provider logout is turned off
   *
   * @param postLogoutRedirectUri Where the provider sends the browser back; must be registered at the provider
   */
  async endSessionUrl(postLogoutRedirectUri: string): Promise<URL | null> {
    const metadata = this.#options.providerLogout ? (await this.#discover()).metadata : null;
    const url = metadata?.end_session_endpoint ? new URL(metadata.end_session_endpoint) : null;

    url?.searchParams.set('client_id', this.#options.clientId);
    url?.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri);

    return url;
  }

  /**
   * Revokes a provider refresh token (RFC 7009), if the provider supports it. Failures are logged, not thrown.
   *
   * @param refreshToken The provider's refresh token
   */
  async revoke(refreshToken: string): Promise<void> {
    try {
      const { metadata } = await this.#discover();

      if (!metadata.revocation_endpoint) {
        return;
      }

      const response = await this.#clientRequest(
        metadata.revocation_endpoint,
        { token: refreshToken, token_type_hint: 'refresh_token' },
        await this.#currentCredentials(),
      );

      if (!response.ok) {
        this.#logger.warn(`Token revocation answered ${response.status}`);
      }
    } catch (error: unknown) {
      this.#logger.warn(`Token revocation failed: ${describeError(error)}`);
    }
  }

  /**
   * Reads the profile from provider claims according to the {@link ClaimMapping}
   *
   * A value that doesn't look like an email (e.g. a `preferred_username` that is a plain login name) is ignored.
   * `email_verified` may be a boolean or the string `"true"` / `"false"` (Apple sends strings at times); any other value
   * counts as unverified. Trusting the provider's emails covers a missing `email_verified`, never an explicit `false`
   * or an unreadable value. A photo URL counts only
   * when it is an absolute `https` URL of at most 2048 characters.
   *
   * @param claims The ID token's or userinfo's claims
   * @param mapping Which claims hold the profile
   */
  static profileFromClaims(claims: Record<string, unknown>, mapping: ClaimMapping): OidcProfile {
    const rawEmail = claims[mapping.email];
    const email =
      typeof rawEmail === 'string' && OidcRelyingParty.#EMAIL.test(rawEmail.trim()) && rawEmail.length <= 254 ? rawEmail.trim() : null;
    const rawName = claims[mapping.name];
    const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim().slice(0, 200) : null;
    const verified = (OidcRelyingParty.#EMAIL_VERIFIED.get(claims['email_verified']) ?? OidcRelyingParty.#UNREADABLE)(mapping.trustEmail);

    return { email, emailVerified: email !== null && verified, name, picture: OidcRelyingParty.#httpsUrl(claims[mapping.picture ?? 'picture']) };
  }

  /** The value when it is an absolute `https` URL of at most 2048 characters, otherwise `null` */
  static #httpsUrl(value: unknown): string | null {
    const url = typeof value === 'string' && value.length <= 2048 ? URL.parse(value.trim()) : null;

    return url?.protocol === 'https:' ? url.href : null;
  }

  /**
   * POSTs a form to an endpoint that authenticates the client (token, revocation), with the client's credentials where
   * the configured `clientAuth` puts them
   */
  #clientRequest(endpoint: string, params: Record<string, string>, credentials: ClientCredentials): Promise<Response> {
    return this.#fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', ...credentials.headers },
      body: new URLSearchParams({ ...params, ...credentials.params }),
      signal: AbortSignal.timeout(OidcRelyingParty.#TIMEOUT),
    });
  }

  /**
   * The client's credentials with the current secret
   *
   * @throws OidcRelyingParty.Failure when the secret fails or doesn't come within the request timeout
   */
  async #currentCredentials(): Promise<ClientCredentials> {
    const [error, credentials] = await tryCatch(firstValueFrom(this.#credentials.pipe(timeout({ first: OidcRelyingParty.#TIMEOUT }))));

    if (error !== null) {
      throw new OidcRelyingParty.Failure(`Client secret unavailable: ${describeError(error)}`);
    }

    return credentials;
  }

  /** POSTs to the token endpoint as the client */
  async #tokenRequest(metadata: ProviderMetadata, params: Record<string, string>): Promise<Record<string, unknown>> {
    const credentials = await this.#currentCredentials();
    const [error, response] = await tryCatch(this.#clientRequest(metadata.token_endpoint, params, credentials));

    if (error !== null) {
      throw new OidcRelyingParty.Failure(`Token endpoint unreachable: ${describeError(error)}`);
    }

    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (!response.ok) {
      const code = String(body['error'] ?? 'unknown_error');
      const message = `Token request (${params['grant_type']}) failed (${response.status}): ${code}`;

      throw code === 'invalid_grant' ? new OidcRelyingParty.Rejected(message) : new OidcRelyingParty.Failure(message);
    }

    return body;
  }

  async #verifyIdToken(idToken: string, metadata: ProviderMetadata, keys: JWTVerifyGetKey): Promise<JWTPayload> {
    const [error, result] = await tryCatch(
      jwtVerify(idToken, keys, { issuer: metadata.issuer, audience: this.#options.clientId, algorithms: OidcRelyingParty.#ALGORITHMS }),
    );

    if (error !== null) {
      throw new OidcRelyingParty.Failure(`Invalid ID token: ${describeError(error)}`);
    }

    return result.payload;
  }

  async #userinfo(endpoint: string, accessToken: string): Promise<Record<string, unknown>> {
    const [error, response] = await tryCatch(
      this.#fetch(endpoint, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(OidcRelyingParty.#TIMEOUT),
      }),
    );

    if (error !== null) {
      throw new OidcRelyingParty.Failure(`Userinfo unreachable: ${describeError(error)}`);
    }

    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
      throw new OidcRelyingParty.Failure(`Userinfo answered ${response.status} ${response.headers.get('content-type') ?? ''}`);
    }

    return (await response.json()) as Record<string, unknown>;
  }

  /** Fetches and caches the discovery document; a failure is retried on the next call */
  #discover(): Promise<Provider> {
    this.#provider ??= this.#fetchProvider().catch((error: unknown) => {
      this.#provider = null;

      throw error;
    });

    return this.#provider;
  }

  async #fetchProvider(): Promise<Provider> {
    const url = `${this.#options.issuerUrl}/.well-known/openid-configuration`;
    const [error, response] = await tryCatch(
      this.#fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(OidcRelyingParty.#TIMEOUT) }),
    );

    if (error !== null) {
      throw new OidcRelyingParty.Failure(`Discovery failed: ${url}: ${describeError(error)}`);
    }

    if (!response.ok) {
      throw new OidcRelyingParty.Failure(`Discovery failed: ${url} answered ${response.status}`);
    }

    // The configured endpoints complete or replace the discovered ones here, so everything after sees one document.
    const document: Partial<Record<keyof ProviderMetadata, unknown>> = {
      ...((await response.json()) as object),
      ...OidcRelyingParty.#discoveryNames(this.#options.endpoints ?? {}),
    };
    const missing = OidcRelyingParty.#REQUIRED.filter(name => typeof document[name] !== 'string');

    if (missing.length > 0) {
      throw new OidcRelyingParty.Failure(
        `Discovery document at ${url} is incomplete: no ${missing.join(', ')} (the endpoints option can supply an endpoint)`,
      );
    }

    const { issuer, authorization_endpoint, token_endpoint, jwks_uri } = document as ProviderMetadata;

    if (issuer !== this.#options.issuerUrl) {
      throw new OidcRelyingParty.Failure(`Discovery issuer ${issuer} does not match the configured issuer ${this.#options.issuerUrl}`);
    }

    const metadata: ProviderMetadata = {
      issuer,
      authorization_endpoint,
      token_endpoint,
      jwks_uri,
      userinfo_endpoint: OidcRelyingParty.#url(document.userinfo_endpoint),
      end_session_endpoint: OidcRelyingParty.#url(document.end_session_endpoint),
      revocation_endpoint: OidcRelyingParty.#url(document.revocation_endpoint),
    };

    this.#logger.log(`Using OIDC provider ${issuer}`);

    return { metadata, keys: createRemoteJWKSet(new URL(jwks_uri), { [customFetch]: this.#fetch }) };
  }

  /** The configured endpoints under their discovery document names, without the ones left out */
  static #discoveryNames(endpoints: OidcEndpoints): Partial<Record<keyof ProviderMetadata, string>> {
    return Object.fromEntries(
      Object.entries(OidcRelyingParty.#ENDPOINTS)
        .map(([option, name]) => [name, endpoints[option as keyof OidcEndpoints]] as const)
        .filter(([, endpoint]) => endpoint !== undefined),
    );
  }

  /**
   * The client secret as one stream, whatever form it was given in: a function is called again for each subscription,
   * a string or an Observable is taken as it is
   */
  static #secrets(secret: OidcClientSecret): Observable<string> {
    return deferMaybeAsync(typeof secret === 'function' ? secret : () => secret);
  }

  /** An optional endpoint of the discovery document: a URL, or `undefined` */
  static #url(value: unknown): string | undefined {
    return typeof value === 'string' && URL.canParse(value) ? value : undefined;
  }

  static #stringOrNull(value: unknown): string | null {
    return typeof value === 'string' && value ? value : null;
  }
}
