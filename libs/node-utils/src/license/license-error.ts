/**
 * Why a license key was refused:
 * - `malformed`: not `base64url(payload).base64url(signature)`, or unset
 * - `untrusted`: the signature does not verify with any trusted public key (tampered, or signed with another key)
 * - `invalid-payload`: signed, but the payload is not JSON with numeric terms, or not the shape the caller expects
 * - `expired`: `validUntil` has passed
 */
export type LicenseProblem = 'malformed' | 'untrusted' | 'invalid-payload' | 'expired';

/** A license key that cannot be used. The message never contains the key itself. */
export class LicenseError extends Error {
  override readonly name = 'LicenseError';

  /**
   * @param problem Why the key was refused
   * @param message A readable explanation, without the key
   */
  constructor(
    readonly problem: LicenseProblem,
    message: string,
  ) {
    super(message);
  }
}
