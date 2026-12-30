declare const checked: unique symbol;

/**
 * The hash a sign-in starts with, as `SignInCodes.challenge` checked it: base64url SHA-256 of a verifier that only the
 * browser that began the sign-in has. At runtime it is a plain string, so it can travel in the state of an `OidcSignIn`
 */
export type SignInChallenge = string & { readonly [checked]: 'SignInChallenge' };

/**
 * A single-use code as the app keeps it. The code itself is not in it, only its hash
 */
export interface StoredSignInCode<Grant> {
  /** SHA-256 of the code as 64 hex characters: the key to find it by */
  readonly codeHash: string;

  /** The challenge of the sign-in, 43 characters */
  readonly challenge: string;

  /** What the code is worth */
  readonly grant: Grant;

  /** Afterwards the code is refused, and the app may delete it */
  readonly expiresAt: Date;
}

/**
 * Where the app keeps its codes, e.g. a database table
 */
export interface SignInCodeStore<Grant> {
  /** Adds a code */
  add(code: StoredSignInCode<Grant>): unknown;

  /**
   * Removes a code and answers it, `null` or `undefined` when there is none. **Of two calls at once for the same code,
   * only one may get it**: `DELETE … RETURNING`, or a `DELETE` whose affected rows are counted. Don't check the expiry
   * here: `SignInCodes` does
   */
  take(codeHash: string): TakenSignInCode<Grant> | null | undefined | Promise<TakenSignInCode<Grant> | null | undefined>;
}

/** What `SignInCodeStore.take` answers */
export type TakenSignInCode<Grant> = Omit<StoredSignInCode<Grant>, 'codeHash'>;

/**
 * Options of `SignInCodes`
 */
export interface SignInCodesOptions<Grant> {
  /** Where the codes are kept */
  readonly store: SignInCodeStore<Grant>;

  /**
   * How long, in milliseconds, the web app has to redeem a code
   *
   * @default 60_000 (1 minute)
   */
  readonly lifetime?: number;
}

/**
 * What the web app posts to redeem a code. Both are checked, so they may come straight from the request's body
 */
export interface RedeemSignInCode {
  /** The `code` of the address the sign-in ended at */
  readonly code: string;

  /** The secret of the browser that began the sign-in */
  readonly verifier: string;
}
