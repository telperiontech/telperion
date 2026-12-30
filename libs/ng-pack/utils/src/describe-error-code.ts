/**
 * The body of an error response that names its reason in `code`, with the details the server sent
 * next to it: e.g. `{ code: 'MEMBERS_LIMIT', message: '…', limit: 10 }`
 */
export interface ErrorCodeBody {
  readonly code: string;
  readonly [detail: string]: unknown;
}

/**
 * The message of an error code: a text, or a function that words it from the body's details
 */
export type ErrorCodeMessage = string | ((body: ErrorCodeBody) => string);

/**
 * Messages by the `code` of an error response's body
 *
 * @example
 * ```ts
 * const CODES: ErrorCodeMessages = {
 *   LAST_OWNER: 'An organization needs at least one owner.',
 *   MEMBERS_LIMIT: ({ limit }) => `The organization has reached its limit of ${limit} members.`,
 * };
 * ```
 */
export type ErrorCodeMessages = Readonly<Record<string, ErrorCodeMessage>>;

/**
 * A body that may name a reason in `code`: an {@link ErrorCodeBody}, one whose `code` is missing, `null` or not a
 * string, or no body at all
 */
export type MaybeErrorCodeBody = { readonly code?: unknown; readonly [detail: string]: unknown } | null | undefined;

/**
 * Words the `code` of a plain body with `codes`.
 *
 * Use it for a refusal that arrives in a successful answer, e.g. `{ canJoin: false, reason: 'MEETING_NOT_OPEN',
 * opensAt }` of an info endpoint, so it reads like the same refusal of a failed
 * request: as a rule for `errors`, the same messages word both,
 * `error => (error instanceof HttpErrorResponse ? describeErrorCode(error.error, CODES) : null)`.
 *
 * - a `code` with an own entry in `codes`: that entry, a text or a function of the body
 * - anything else (no body, no `code`, a `code` that is not a string or has no entry): `fallback`
 *
 * @example
 * ```ts
 * import { describeErrorCode } from '@telperion/ng-pack/utils';
 *
 * const CODES: ErrorCodeMessages = {
 *   MEETING_NOT_OPEN: ({ opensAt }) => `This meeting opens at ${opensAt}.`,
 * };
 *
 * // `info` is `{ canJoin: false, reason: 'MEETING_NOT_OPEN', opensAt: '…' }`
 * readonly refusal = computed(() => describeErrorCode({ ...info(), code: info().reason }, CODES, ''));
 * ```
 *
 * @param body The body that names the reason in `code`, with its details
 * @param codes Messages by code
 * @param fallback The message of a body without a known code
 * @returns The code's message, else `fallback`
 */
export function describeErrorCode(body: MaybeErrorCodeBody, codes: ErrorCodeMessages): string | undefined;
export function describeErrorCode(body: MaybeErrorCodeBody, codes: ErrorCodeMessages, fallback: string): string;
export function describeErrorCode(body: MaybeErrorCodeBody, codes: ErrorCodeMessages, fallback?: string): string | undefined {
  const code = body?.code;
  // Own entries only: a code such as `toString` must not reach the prototype's functions
  const message = typeof code === 'string' && Object.hasOwn(codes, code) ? codes[code] : undefined;

  return (typeof message === 'function' ? message(body as ErrorCodeBody) : message) ?? fallback;
}
