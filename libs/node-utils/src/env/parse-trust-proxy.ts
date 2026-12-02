/**
 * Reads a `TRUST_PROXY` environment variable as the value of Express' `trust proxy` setting
 *
 * | Value | Result |
 * | --- | --- |
 * | unset, empty or whitespace only | `undefined`: keep Express' default (trust no proxy) |
 * | `'true'` / `'false'` | `true` / `false` |
 * | digits only, e.g. `'1'` | the number of proxy hops to trust |
 * | anything else | the trimmed text, e.g. `'loopback, uniquelocal'` or a list of subnets |
 *
 * Fits `defineEnv` fields as it is, so the validated environment carries the parsed value.
 *
 * ```typescript
 * import { parseTrustProxy } from '@telperion/node-utils/env';
 *
 * const trustProxy = parseTrustProxy(process.env['TRUST_PROXY']);
 *
 * if (trustProxy !== undefined) {
 *   app.set('trust proxy', trustProxy); // req.protocol and req.ip from X-Forwarded-* headers
 * }
 * ```
 *
 * @param value The variable's value
 * @returns The `trust proxy` setting, `undefined` when the variable is not set
 */
export function parseTrustProxy(value: string | undefined): boolean | number | string | undefined {
  const trimmed = value?.trim();

  return !trimmed
    ? undefined
    : trimmed === 'true' || trimmed === 'false'
      ? trimmed === 'true'
      : /^\d+$/.test(trimmed)
        ? Number(trimmed)
        : trimmed;
}
