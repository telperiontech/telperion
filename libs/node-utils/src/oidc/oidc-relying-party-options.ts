import type { MaybeAsync } from '@telperion/rx-utils/from-maybe-async';
import type { Observable } from 'rxjs';

/** Which provider claims hold the profile */
export interface ClaimMapping {
  /** Claim holding the email address, e.g. `email`, `preferred_username` or `upn` */
  email: string;
  /** Claim holding the display name, e.g. `name` */
  name: string;
  /** Treat this provider's emails as verified when it doesn't say (no `email_verified`), e.g. a company directory */
  trustEmail: boolean;
  /** Claim holding the profile photo's URL (default `picture`, the standard claim, which Google uses too) */
  picture?: string;
}

/** Where an {@link OidcRelyingParty} reports what happened: Nest's `Logger` fits, and so does `console` */
export interface OidcLogger {
  log(message: string): void;
  warn(message: string): void;
}

/**
 * A provider's endpoints, for the ones its discovery document leaves out or gets wrong. Each value replaces the
 * discovered one; an endpoint left out here stays as discovered.
 */
export interface OidcEndpoints {
  /** Instead of `authorization_endpoint` */
  authorization?: string;
  /** Instead of `token_endpoint` */
  token?: string;
  /** Instead of `jwks_uri` */
  jwks?: string;
  /** Instead of `userinfo_endpoint` */
  userinfo?: string;
  /** Instead of `end_session_endpoint` */
  endSession?: string;
  /** Instead of `revocation_endpoint` */
  revocation?: string;
}

/**
 * How the client proves who it is at the token and revocation endpoints: `client_secret_basic` sends the client id and
 * secret in an `Authorization: Basic` header, `client_secret_post` sends them as `client_id` and `client_secret` in the
 * request's form body, with no `Authorization` header
 */
export type OidcClientAuth = 'client_secret_basic' | 'client_secret_post';

/**
 * The client secret, fixed or renewing:
 * - a string: the same secret for every request
 * - a function: called for every request that authenticates the client, e.g. one that reads the current secret
 * - an Observable: every such request takes its first value on subscribing, so it should replay the current secret,
 *   e.g. {@link ClientSecretJwt.renewed} or any stream with `shareReplay(1)`
 */
export type OidcClientSecret = string | Observable<string> | (() => MaybeAsync<string>);

/**
 * The authorization URL's parameters the relying party sets itself: {@link OidcRelyingPartyOptions.authorizationParams}
 * cannot set them
 */
export type OidcControlledAuthorizationParam =
  | 'response_type'
  | 'client_id'
  | 'redirect_uri'
  | 'scope'
  | 'state'
  | 'nonce'
  | 'code_challenge'
  | 'code_challenge_method';

/** An OpenID provider and the relying party's registration there */
export interface OidcRelyingPartyOptions {
  /** The provider's issuer identifier; its discovery document is read from `<issuerUrl>/.well-known/openid-configuration` */
  issuerUrl: string;
  clientId: string;
  /**
   * Sent the way {@link clientAuth} says: a string, or a function or Observable for a secret that renews (see
   * {@link OidcClientSecret}), read again for every token, refresh and revocation request
   */
  clientSecret: OidcClientSecret;
  /** How the client id and secret are sent on code exchange, refresh and revocation (default `client_secret_basic`) */
  clientAuth?: OidcClientAuth;
  /**
   * Endpoints that complete or replace the discovery document's, e.g. `{ token: 'https://id.example.com/token' }` for
   * a provider whose document has no `token_endpoint`. The issuer always comes from the document and must equal
   * {@link issuerUrl}.
   */
  endpoints?: OidcEndpoints;
  /** The scopes to ask for, e.g. `openid email profile` (add `offline_access` for a refresh token) */
  scope: string;
  claims: ClaimMapping;
  /** The callback registered at the provider */
  redirectUri: string;
  /**
   * Extra parameters of the authorization URL, e.g. `{ response_mode: 'form_post' }` or `{ prompt: 'select_account' }`.
   * The parameters the relying party sets itself ({@link OidcControlledAuthorizationParam}) cannot be set here: the
   * constructor throws a `TypeError` naming them.
   */
  authorizationParams?: Record<string, string>;
  /** Whether {@link OidcRelyingParty.endSessionUrl} offers the provider's logout (default `false`) */
  providerLogout?: boolean;
  /**
   * The `fetch` for every request to the provider, the JWKS included (default: the global `fetch`), e.g. one with a
   * `publicOnlyConnector` dispatcher when the issuer comes from user input
   */
  fetch?: typeof fetch;
  /** Where to report the provider in use and failed revocations (default: nowhere) */
  logger?: OidcLogger;
}

/** What the provider says about the person, from a verified ID token or the userinfo endpoint */
export interface OidcProfile {
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  /** The profile photo's URL: `https` only, otherwise `null` */
  picture: string | null;
}

/** A provider account (`iss` + `sub`) and its profile */
export interface OidcIdentity extends OidcProfile {
  issuer: string;
  subject: string;
}

/** Values kept between redirecting to the provider and its callback, e.g. in a sealed cookie */
export interface OidcRequest {
  state: string;
  nonce: string;
  codeVerifier: string;
}

/** Result of a completed sign-in */
export interface OidcSignIn {
  identity: OidcIdentity;
  /** Present when the provider granted `offline_access`: lets the relying party re-read the profile later */
  refreshToken: string | null;
}

/** Result of refreshing at the provider */
export interface OidcRefresh {
  /** Fresh profile, or `null` when the provider offers neither an ID token nor userinfo on refresh */
  profile: OidcProfile | null;
  /** The provider's next refresh token (rotation), or `null` to keep using the current one */
  refreshToken: string | null;
}
