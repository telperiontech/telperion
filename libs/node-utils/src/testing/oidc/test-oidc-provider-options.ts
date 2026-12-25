/** An account at a {@link TestOidcProvider}: what its ID tokens say about the person */
export interface TestOidcAccount {
  /** The `sub` claim */
  readonly subject: string;
  /** The `name` claim; `null` leaves it out */
  readonly name: string | null;
  /** The `email` claim; `null` leaves it and `email_verified` out */
  readonly email: string | null;
  /** The `email_verified` claim */
  readonly emailVerified: boolean;
  /** The `picture` claim; `null` leaves it out */
  readonly picture: string | null;
}

/** The one client a {@link TestOidcProvider} knows, and where the provider listens */
export interface TestOidcProviderOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  /** The client's callback: the only `redirect_uri` the provider accepts */
  readonly redirectUri: string;
  /** Where a sign-out may send the browser back to (default: anywhere) */
  readonly postLogoutRedirectUris?: readonly string[];
  /** Accounts to start with, completed like those of {@link TestOidcProvider.account} */
  readonly accounts?: readonly Partial<TestOidcAccount>[];
  /** The port to listen on, e.g. one the system under test was configured with (default: a free one) */
  readonly port?: number;
  /**
   * The address to listen on, e.g. `0.0.0.0` in a container. The issuer stays `http://localhost:<port>`.
   *
   * @default '127.0.0.1'
   */
  readonly host?: string;
}
