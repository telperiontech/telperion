import { cond } from '@telperion/js-utils/cond';

/**
 * Why a screen capture did not start, as {@link displayMediaFailure} tells it:
 *
 * - `'dismissed'`: the user closed the browser's picker without picking. Their own doing: needs no message.
 * - `'blocked'`: the system, the browser or the page's permissions policy refused, not the user.
 * - `'failed'`: anything else (nothing to capture, the capture could not be read, no user gesture, a browser
 *   without screen capture, …).
 */
export type DisplayMediaFailure = 'dismissed' | 'blocked' | 'failed';

/**
 * Options of {@link displayMediaFailure}
 */
export interface DisplayMediaFailureOptions {
  /**
   * Whether the page's permissions policy (`display-capture`) lets it capture a screen. By default asked from
   * `document.featurePolicy`, which only Chromium browsers have; `true` elsewhere. Give it when you know better
   * (e.g. from `navigator.permissions.query({ name: 'display-capture' })`, which Chromium and Safari answer), or in tests.
   */
  policyAllows?: boolean;
}

/**
 * How browsers word a `NotAllowedError` that is not the user's doing: Chromium's "Permission denied by system",
 * "Access to the feature "display-capture" is disallowed by permissions policy." and "Killswitch on"
 */
const REFUSED_BY = /system|policy|killswitch/i;

/**
 * Tells why a `getDisplayMedia` request (e.g. `displayMediaTracks`) did not start, from its error: whether
 * the user dismissed the picker themself (stay silent) or something refused or broke (say so).
 *
 * Browsers reject both a dismissed picker and a refusal with the same `NotAllowedError`, so the two are told
 * apart by the page's permissions policy, where the browser tells it, and by the wording of the error:
 *
 * - no error (`undefined`, `null`) → `undefined`
 * - an error whose `name` is not `NotAllowedError` → `'failed'`: `NotFoundError`, `NotReadableError`,
 *   `AbortError`, `InvalidStateError` (no user gesture), `TypeError` (no screen capture, bad constraints), …
 * - a `NotAllowedError` while the permissions policy disallows `display-capture`, or worded as a refusal by the
 *   system, a policy or a kill switch (Chromium) → `'blocked'`
 * - any other `NotAllowedError` → `'dismissed'`: Chromium's "Permission denied by user", "Permission dismissed"
 *   and plain "Permission denied", and the one message Firefox and Safari have for every case
 *
 * **Known limit:** a refusal that comes without a picker and is worded like a dismissal cannot be told apart
 * from one, and reads as `'dismissed'`. That is every refusal in Firefox and Safari (a disallowing permissions
 * policy included, unless `policyAllows` is given), and in Chromium a capture disallowed by an enterprise policy
 * or by the app that embeds the browser, which give the plain "Permission denied". Firefox on macOS without the
 * system's screen recording permission rejects with `NotFoundError`, which reads as `'failed'`.
 *
 * ```ts
 * import { displayMediaFailure } from '@telperion/dom-utils/media/display-media-failure';
 * import { displayMediaTracks } from '@telperion/dom-utils/media/display-media-tracks';
 *
 * const messages = { dismissed: '', blocked: 'Screen sharing is blocked here.', failed: 'Screen sharing could not start.' };
 *
 * shareButton.addEventListener('click', async () => {
 *   const error = await Array.fromAsync(displayMediaTracks()).then(() => undefined, (reason: unknown) => reason);
 *
 *   alertBox.textContent = messages[displayMediaFailure(error) ?? 'dismissed'];
 * });
 * ```
 *
 * @param error The error the request rejected with, or nothing when it did not fail
 * @param options The answer of the page's permissions policy, when not asked from the document
 * @returns Why the capture did not start; `undefined` without an error
 */
export function displayMediaFailure(
  error: unknown,
  { policyAllows = displayCapturePolicyAllows() }: DisplayMediaFailureOptions = {},
): DisplayMediaFailure | undefined {
  // Anything can be thrown: what is not an error has no name, and so reads as a failure
  const { name, message = '' } = Object(error) as { name?: unknown; message?: unknown };

  return cond(
    [error === undefined || error === null, undefined],
    [name !== 'NotAllowedError', 'failed' as const],
    [!policyAllows || REFUSED_BY.test(String(message)), 'blocked' as const],
    [true, 'dismissed' as const],
  );
}

/**
 * Whether the page's permissions policy lets it capture a screen; `true` where the browser does not tell
 * (Firefox, Safari) and outside a document
 */
function displayCapturePolicyAllows(): boolean {
  const { featurePolicy } = (globalThis.document ?? {}) as { featurePolicy?: { allowsFeature(feature: string): boolean } };

  return featurePolicy?.allowsFeature('display-capture') ?? true;
}
