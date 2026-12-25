import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { seconds } from '@telperion/js-utils/time/seconds';
import { withoutTrailingSlash } from '@telperion/js-utils/url/without-trailing-slash';
import { createRemoteJWKSet, customFetch, type JWTPayload, jwtVerify, type JWTVerifyGetKey } from 'jose';

import type { OidcEndpoints, OidcLogger, OidcRelyingPartyOptions } from './oidc-relying-party-options';

/** The parts of a provider's discovery document the OIDC classes use */
export interface ProviderMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
  end_session_endpoint?: string;
  revocation_endpoint?: string;
}

/** The metadata every use of a provider needs: who it is and where its keys are */
type RequiredMetadata = 'issuer' | 'jwks_uri';

/** The metadata of a provider whose document has the endpoints `R` */
type MetadataWith<R extends keyof ProviderMetadata> = Partial<ProviderMetadata> & Required<Pick<ProviderMetadata, R | RequiredMetadata>>;

/** Which provider to read, and what its document must have */
export interface OidcProviderOptions<R extends keyof ProviderMetadata> extends Pick<
  OidcRelyingPartyOptions,
  'issuerUrl' | 'endpoints' | 'fetch' | 'logger'
> {
  /** The endpoints the caller can't work without, besides the issuer and the JWKS */
  required: readonly R[];
}

/** An ID token that passed every check but the nonce's, which is the caller's */
export interface VerifiedIdToken {
  issuer: string;
  subject: string;
  claims: JWTPayload;
}

/**
 * An OpenID provider as its discovery document and its keys describe it: the part `OidcRelyingParty` and
 * `OidcIdTokenVerifier` share, so every ID token goes through the same checks. Internal to this entry point.
 */
export class OidcProvider<R extends keyof ProviderMetadata = never> {
  static readonly Failure = class OidcFailure extends Error {};

  /** How long one request to the provider may take */
  static readonly TIMEOUT = seconds(10);

  static readonly #ALGORITHMS = ['RS256', 'ES256', 'PS256'];
  static readonly #SILENT: OidcLogger = { log: () => undefined, warn: () => undefined };

  /**
   * The `typ` headers that say a token is no ID token: an access token (RFC 9068), which a provider may sign with the
   * same key, `iss` and `aud`. A missing `typ` is fine, since not every provider sets one on ID tokens.
   */
  static readonly #OTHER_TYPES = new Set(['at+jwt']);

  /** The discovery document's name for each endpoint of the `endpoints` option */
  static readonly #ENDPOINTS: Record<keyof OidcEndpoints, keyof ProviderMetadata> = {
    authorization: 'authorization_endpoint',
    token: 'token_endpoint',
    jwks: 'jwks_uri',
    userinfo: 'userinfo_endpoint',
    endSession: 'end_session_endpoint',
    revocation: 'revocation_endpoint',
  };

  readonly fetch: typeof fetch;
  readonly logger: OidcLogger;
  readonly #options: OidcProviderOptions<R>;
  #discovered: Promise<{ metadata: MetadataWith<R>; keys: JWTVerifyGetKey }> | null = null;

  constructor(options: OidcProviderOptions<R>) {
    this.#options = { ...options, issuerUrl: withoutTrailingSlash(options.issuerUrl) };
    this.fetch = options.fetch ?? ((input, init) => fetch(input, init));
    this.logger = options.logger ?? OidcProvider.#SILENT;
  }

  /** The discovery document, completed by the configured endpoints */
  async metadata(): Promise<MetadataWith<R>> {
    return (await this.#discover()).metadata;
  }

  /**
   * Verifies an ID token's signature, `iss`, `aud`, `exp` and `sub`, and that it is not an access token. The nonce is
   * left to the caller.
   *
   * @param idToken The ID token
   * @param audience The client id the token must be for
   * @throws OidcProvider.Failure when the token can't be trusted or the provider can't be reached
   */
  async verifyIdToken(idToken: string, audience: string): Promise<VerifiedIdToken> {
    const { metadata, keys } = await this.#discover();
    const [error, result] = await tryCatch(
      jwtVerify(idToken, keys, {
        issuer: metadata.issuer,
        audience,
        algorithms: OidcProvider.#ALGORITHMS,
        // jose checks an `exp` only when there is one
        requiredClaims: ['exp'],
      }),
    );

    if (error !== null) {
      throw new OidcProvider.Failure(`Invalid ID token: ${describeError(error)}`);
    }

    const { payload, protectedHeader } = result;

    if (OidcProvider.#OTHER_TYPES.has(OidcProvider.#mediaType(protectedHeader.typ))) {
      throw new OidcProvider.Failure(`Invalid ID token: its type is ${protectedHeader.typ}`);
    }

    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new OidcProvider.Failure('ID token without subject');
    }

    return { issuer: metadata.issuer, subject: payload.sub, claims: payload };
  }

  /** Fetches and caches the discovery document; a failure is retried on the next call */
  #discover(): Promise<{ metadata: MetadataWith<R>; keys: JWTVerifyGetKey }> {
    this.#discovered ??= this.#fetchDocument().catch((error: unknown) => {
      this.#discovered = null;

      throw error;
    });

    return this.#discovered;
  }

  async #fetchDocument(): Promise<{ metadata: MetadataWith<R>; keys: JWTVerifyGetKey }> {
    const url = `${this.#options.issuerUrl}/.well-known/openid-configuration`;
    const [error, response] = await tryCatch(
      this.fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(OidcProvider.TIMEOUT) }),
    );

    if (error !== null) {
      throw new OidcProvider.Failure(`Discovery failed: ${url}: ${describeError(error)}`);
    }

    if (!response.ok) {
      throw new OidcProvider.Failure(`Discovery failed: ${url} answered ${response.status}`);
    }

    // The configured endpoints complete or replace the discovered ones here, so everything after sees one document.
    const document: Partial<Record<keyof ProviderMetadata, unknown>> = {
      ...((await response.json()) as object),
      ...OidcProvider.#discoveryNames(this.#options.endpoints ?? {}),
    };
    const required: (keyof ProviderMetadata)[] = ['issuer', ...this.#options.required, 'jwks_uri'];
    const missing = required.filter(name => typeof document[name] !== 'string');

    if (missing.length > 0) {
      throw new OidcProvider.Failure(
        `Discovery document at ${url} is incomplete: no ${missing.join(', ')} (the endpoints option can supply an endpoint)`,
      );
    }

    const verified = document as MetadataWith<R>;

    if (verified.issuer !== this.#options.issuerUrl) {
      throw new OidcProvider.Failure(
        `Discovery issuer ${verified.issuer} does not match the configured issuer ${this.#options.issuerUrl}`,
      );
    }

    const metadata: MetadataWith<R> = {
      ...verified,
      userinfo_endpoint: OidcProvider.#url(document.userinfo_endpoint),
      end_session_endpoint: OidcProvider.#url(document.end_session_endpoint),
      revocation_endpoint: OidcProvider.#url(document.revocation_endpoint),
    };

    this.logger.log(`Using OIDC provider ${metadata.issuer}`);

    return { metadata, keys: createRemoteJWKSet(new URL(metadata.jwks_uri), { [customFetch]: this.fetch }) };
  }

  /** The configured endpoints under their discovery document names, without the ones left out */
  static #discoveryNames(endpoints: OidcEndpoints): Partial<Record<keyof ProviderMetadata, string>> {
    return Object.fromEntries(
      Object.entries(OidcProvider.#ENDPOINTS)
        .map(([option, name]) => [name, endpoints[option as keyof OidcEndpoints]] as const)
        .filter(([, endpoint]) => endpoint !== undefined),
    );
  }

  /** A `typ` header in one form: lower case, without the `application/` a JWT may leave out (RFC 7515) */
  static #mediaType(typ: unknown): string {
    return String(typ ?? '')
      .toLowerCase()
      .replace(/^application\//, '');
  }

  /** An optional endpoint of the discovery document: a URL, or `undefined` */
  static #url(value: unknown): string | undefined {
    return typeof value === 'string' && URL.canParse(value) ? value : undefined;
  }
}
