import { HttpErrorResponse } from '@angular/common/http';

import { describeHttpError } from './describe-http-error';

const response = (init: ConstructorParameters<typeof HttpErrorResponse>[0]) => new HttpErrorResponse({ url: '/api', ...init });

describe('describeHttpError', () => {
  it('returns the message of a NestJS error body', () => {
    expect(describeHttpError(response({ status: 404, statusText: 'Not Found', error: { message: 'Project not found', statusCode: 404 } })))
      .toBe('Project not found');
  });

  it('joins the messages of a validation error body', () => {
    const error = response({ status: 400, statusText: 'Bad Request', error: { message: ['email must be an email', 'role is invalid'] } });

    expect(describeHttpError(error)).toBe('email must be an email; role is invalid');
    expect(describeHttpError(error, { separator: ', ' })).toBe('email must be an email, role is invalid');
  });

  it('returns a plain text body', () => {
    expect(describeHttpError(response({ status: 502, statusText: 'Bad Gateway', error: 'Upstream is down' }))).toBe('Upstream is down');
  });

  it('describes an unreachable server', () => {
    const error = response({ status: 0, statusText: 'Unknown Error', error: { type: 'error' } });

    expect(describeHttpError(error)).toBe('Cannot reach the server');
    expect(describeHttpError(error, { offline: 'Cannot reach the admin API' })).toBe('Cannot reach the admin API');
  });

  it('falls back to the status and its text', () => {
    expect(describeHttpError(response({ status: 500, statusText: 'Internal Server Error', error: null }))).toBe('500 Internal Server Error');
    // HttpErrorResponse fills an empty status text (HTTP/2) with 'Unknown Error'
    expect(describeHttpError(response({ status: 500, statusText: '', error: { message: '' } }))).toBe('500 Unknown Error');
  });

  describe('fallback', () => {
    const fallback = 'Something went wrong. Please try again.';

    it('takes the place of the body, the text and the status', () => {
      expect(describeHttpError(response({ status: 404, statusText: 'Not Found', error: { message: 'Project not found' } }), { fallback })).toBe(fallback);
      expect(describeHttpError(response({ status: 400, statusText: 'Bad Request', error: { message: ['a', 'b'] } }), { fallback })).toBe(fallback);
      expect(describeHttpError(response({ status: 502, statusText: 'Bad Gateway', error: 'Upstream is down' }), { fallback })).toBe(fallback);
      expect(describeHttpError(response({ status: 500, statusText: 'Internal Server Error', error: null }), { fallback })).toBe(fallback);
    });

    it('comes after codes, statuses and offline', () => {
      const options = { fallback, codes: { LAST_OWNER: 'Keep one owner' }, statuses: { 409: 'The name is taken' }, offline: 'Offline' };

      expect(describeHttpError(response({ status: 409, statusText: 'Conflict', error: { code: 'LAST_OWNER' } }), options)).toBe('Keep one owner');
      expect(describeHttpError(response({ status: 409, statusText: 'Conflict', error: { code: 'OTHER', message: 'taken' } }), options)).toBe('The name is taken');
      expect(describeHttpError(response({ status: 0, statusText: 'Unknown Error', error: { type: 'error' } }), options)).toBe('Offline');
      expect(describeHttpError(response({ status: 0, statusText: 'Unknown Error', error: { type: 'error' } }), { fallback })).toBe('Cannot reach the server');
    });

    it('takes the place of the description of other values', () => {
      expect(describeHttpError(new Error('boom'), { fallback })).toBe(fallback);
      expect(describeHttpError('boom', { fallback })).toBe(fallback);
    });
  });

  it('ignores an empty message list', () => {
    expect(describeHttpError(response({ status: 422, statusText: 'Unprocessable Entity', error: { message: [] } }))).toBe('422 Unprocessable Entity');
  });

  describe('codes and statuses', () => {
    const codes = {
      LAST_OWNER: 'An organization needs at least one owner.',
      MEMBERS_LIMIT: ({ limit }: { limit?: unknown }) => `The limit is ${limit} members.`,
    };
    const refusal = (status: number, body: object) => response({ status, statusText: 'Refused', error: body });

    it('words a known code, as a text or from the body', () => {
      expect(describeHttpError(refusal(409, { code: 'LAST_OWNER', message: 'last owner' }), { codes })).toBe('An organization needs at least one owner.');
      expect(describeHttpError(refusal(403, { code: 'MEMBERS_LIMIT', message: 'limit', limit: 10 }), { codes })).toBe('The limit is 10 members.');
    });

    it('puts a code before the status message', () => {
      expect(describeHttpError(refusal(409, { code: 'LAST_OWNER' }), { codes, statuses: { 409: 'Conflict' } }))
        .toBe('An organization needs at least one owner.');
    });

    it('words an unknown code by its status, then by its body', () => {
      expect(describeHttpError(refusal(404, { code: 'GONE', message: 'gone' }), { codes, statuses: { 404: 'Not here' } })).toBe('Not here');
      expect(describeHttpError(refusal(404, { code: 'GONE', message: 'gone' }), { codes })).toBe('gone');
    });

    it('ignores codes that only the prototype has', () => {
      expect(describeHttpError(refusal(400, { code: 'toString', message: 'bad' }), { codes })).toBe('bad');
    });

    it('ignores a code that is not a string', () => {
      expect(describeHttpError(refusal(400, { code: 404, message: 'bad' }), { codes: { 404: 'number' } })).toBe('bad');
    });

    it('describes errors without an HTTP response as before', () => {
      expect(describeHttpError(new Error('boom'), { codes, statuses: { 500: 'x' } })).toBe('boom');
    });
  });

  it('describes other values with describeError', () => {
    expect(describeHttpError(new Error('Request failed', { cause: new Error('ECONNRESET') }))).toBe('Request failed; caused by: ECONNRESET');
    expect(describeHttpError('plain')).toBe('plain');
    expect(describeHttpError(undefined)).toBe('undefined');
  });

  it('describes errors of work that is not an HTTP request', () => {
    // getUserMedia
    expect(describeHttpError(new DOMException('Permission denied', 'NotAllowedError'))).toBe('Permission denied');
    expect(describeHttpError(new DOMException('', 'NotFoundError'))).toBe('NotFoundError');
    // A plain error body passed through postMessage
    expect(describeHttpError({ message: 'The host refused the call' })).toBe('The host refused the call');
  });
});
