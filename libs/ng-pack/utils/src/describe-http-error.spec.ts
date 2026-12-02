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

  it('ignores an empty message list', () => {
    expect(describeHttpError(response({ status: 422, statusText: 'Unprocessable Entity', error: { message: [] } }))).toBe('422 Unprocessable Entity');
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
