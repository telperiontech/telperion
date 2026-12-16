// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { displayMediaFailure } from './display-media-failure';

/** The one message Firefox has for every `NotAllowedError` */
const FIREFOX_NOT_ALLOWED = 'The request is not allowed by the user agent or the platform in the current context.';
/** The one message Safari has for every `NotAllowedError` */
const SAFARI_NOT_ALLOWED = `${FIREFOX_NOT_ALLOWED.slice(0, -1)}, possibly because the user denied permission.`;
/** Chromium's rejection where the page's permissions policy disallows the capture */
const CHROME_POLICY = 'Access to the feature "display-capture" is disallowed by permissions policy.';
const notAllowed = (message: string) => new DOMException(message, 'NotAllowedError');
/** Makes the document answer for its permissions policy, like Chromium's `document.featurePolicy` */
const stubPolicy = (allows: boolean) => {
  const allowsFeature = vi.fn(() => allows);

  vi.stubGlobal('document', { featurePolicy: { allowsFeature } });

  return allowsFeature;
};

describe('displayMediaFailure', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([undefined, null])('is undefined without an error (%s)', error => {
    expect(displayMediaFailure(error)).toBeUndefined();
    expect(displayMediaFailure(error, { policyAllows: false })).toBeUndefined();
  });

  it.each([
    ['Chrome, picker cancelled', 'Permission denied by user'],
    ['Chrome, picker cancelled (older versions)', 'Permission denied'],
    ['Chrome, prompt dismissed', 'Permission dismissed'],
    ['Firefox', FIREFOX_NOT_ALLOWED],
    ['Safari', SAFARI_NOT_ALLOWED],
    ['no message', ''],
  ])('reads a dismissed picker as dismissed: %s', (_, message) => {
    expect(displayMediaFailure(notAllowed(message))).toBe('dismissed');
    expect(displayMediaFailure(notAllowed(message), { policyAllows: true })).toBe('dismissed');
  });

  it.each([
    ['Chrome, refused by the system', 'Permission denied by system'],
    ['Chrome, permissions policy', CHROME_POLICY],
    ['Chrome, kill switch', 'Killswitch on'],
  ])('reads a refusal worded as one as blocked: %s', (_, message) => {
    expect(displayMediaFailure(notAllowed(message))).toBe('blocked');
    expect(displayMediaFailure(notAllowed(message), { policyAllows: true })).toBe('blocked');
  });

  it.each([
    ['Chrome', 'Permission denied'],
    ['Firefox', FIREFOX_NOT_ALLOWED],
    ['Safari', SAFARI_NOT_ALLOWED],
  ])('reads any NotAllowedError as blocked while the permissions policy disallows: %s', (_, message) => {
    expect(displayMediaFailure(notAllowed(message), { policyAllows: false })).toBe('blocked');
  });

  it.each([
    ['Chrome, nothing to capture', new DOMException('Requested device not found', 'NotFoundError')],
    ['Firefox, nothing to capture', new DOMException('The object can not be found here.', 'NotFoundError')],
    ['Chrome, capture could not start', new DOMException('Could not start video source', 'NotReadableError')],
    ['Firefox, capture could not start', new DOMException('Failed to allocate videosource', 'NotReadableError')],
    ['Chrome, aborted', new DOMException('Invalid state', 'AbortError')],
    ['Firefox, aborted', new DOMException('The operation was aborted.', 'AbortError')],
    ['Chrome, no user gesture', new DOMException('getDisplayMedia() requires transient activation (user gesture).', 'InvalidStateError')],
    ['Firefox, no user gesture', new DOMException('getDisplayMedia requires transient activation from a user gesture.', 'InvalidStateError')],
    ['Safari, no user gesture', new DOMException('getDisplayMedia must be called from a user gesture handler.', 'InvalidStateError')],
    ['Firefox, constraints', new DOMException('Constraints could not be satisfied.', 'OverconstrainedError')],
    ['no screen capture', new TypeError('navigator.mediaDevices.getDisplayMedia is not a function')],
    ['a plain error', new Error('Permission denied by system')],
    ['a thrown string', 'Permission denied'],
    ['a thrown object', {}],
  ])('reads everything else as failed: %s', (_, error) => {
    expect(displayMediaFailure(error)).toBe('failed');
    expect(displayMediaFailure(error, { policyAllows: false })).toBe('failed');
  });

  it('asks the document for its permissions policy where the browser tells it', () => {
    const allowsFeature = stubPolicy(false);

    expect(displayMediaFailure(notAllowed('Permission denied'))).toBe('blocked');
    expect(allowsFeature).toHaveBeenCalledWith('display-capture');

    stubPolicy(true);
    expect(displayMediaFailure(notAllowed('Permission denied'))).toBe('dismissed');
  });

  it('prefers the given answer of the permissions policy to the document', () => {
    stubPolicy(false);

    expect(displayMediaFailure(notAllowed('Permission denied'), { policyAllows: true })).toBe('dismissed');
  });

  it('takes the policy as allowing outside a document', () => {
    vi.stubGlobal('document', undefined);

    expect(displayMediaFailure(notAllowed(FIREFOX_NOT_ALLOWED))).toBe('dismissed');
  });
});
