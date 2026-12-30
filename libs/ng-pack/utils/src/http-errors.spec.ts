import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { httpErrorMessage, httpErrors } from './http-errors';

const refusal = (status: number, error: unknown = null, headers?: HttpHeaders) =>
  new HttpErrorResponse({ url: '/api', status, statusText: status === 0 ? 'Unknown Error' : 'Refused', error, headers });

describe('httpErrors', () => {
  it('words a failed request by its status, and by offline without an answer', () => {
    const rule = httpErrors({ 409: 'The name is taken.', offline: 'Offline.' });

    expect(rule(refusal(409))).toBe('The name is taken.');
    expect(rule(refusal(0, { type: 'error' }))).toBe('Offline.');
    expect(rule(refusal(500))).toBeNull();
    expect(httpErrors({})(refusal(0))).toBeNull();
  });

  it('puts the code of the body before the status', () => {
    const rule = httpErrors({ 409: 'Conflict', LAST_OWNER: 'Keep one owner.', MEMBERS_LIMIT: ({ body }) => `At most ${body['limit']}.`, SILENT: () => null });

    expect(rule(refusal(409, { code: 'LAST_OWNER' }))).toBe('Keep one owner.');
    expect(rule(refusal(403, { code: 'MEMBERS_LIMIT', limit: 10 }))).toBe('At most 10.');
    expect(rule(refusal(409, { code: 'OTHER' }))).toBe('Conflict');
    expect(rule(refusal(409, { code: 'SILENT' }))).toBe('Conflict');
  });

  it('ignores codes that are not texts, or that only the prototype has', () => {
    const rule = httpErrors({ 404: 'Not here' });

    expect(rule(refusal(400, { code: 404 }))).toBeNull();
    expect(rule(refusal(400, { code: 'toString' }))).toBeNull();
  });

  it('gives a function the details', () => {
    const error = refusal(422, { message: ['email must be an email', '', 'role is invalid'] }, new HttpHeaders({ 'retry-after': '3' }));
    const words = vi.fn(({ serverMessage, headers }: { serverMessage: string | null; headers: HttpHeaders }) => `${serverMessage} (${headers.get('retry-after')})`);

    expect(httpErrors({ 422: words })(error)).toBe('email must be an email; role is invalid (3)');
    expect(words).toHaveBeenCalledWith(expect.objectContaining({ status: 422, code: null, error }));
  });

  it('gives an empty body and no server message when there is none', () => {
    const seen = vi.fn(() => null);

    httpErrors({ 500: seen })(refusal(500));
    httpErrors({ 502: seen })(refusal(502, 'Upstream is down'));
    expect(seen).toHaveBeenNthCalledWith(1, expect.objectContaining({ body: {}, serverMessage: null }));
    expect(seen).toHaveBeenNthCalledWith(2, expect.objectContaining({ body: {}, serverMessage: 'Upstream is down' }));
  });

  it('leaves other errors to the next rule', () => {
    const rule = httpErrors({ 500: 'Oops', offline: 'Offline' });

    expect([new Error('x'), { status: 500 }, 'x', null, undefined].map(rule)).toEqual(Array(5).fill(null));
  });
});

describe('httpErrorMessage', () => {
  it('says what the server said, else that nothing answered, else the status', () => {
    expect(httpErrorMessage(refusal(404, { message: 'Project not found' }))).toBe('Project not found');
    expect(httpErrorMessage(refusal(502, 'Upstream is down'))).toBe('Upstream is down');
    expect(httpErrorMessage(refusal(0, { type: 'error' }))).toBe('Cannot reach the server');
    expect(httpErrorMessage(refusal(500, { message: '' }))).toBe('500 Refused');
    expect(httpErrorMessage(refusal(422, { message: [] }))).toBe('422 Refused');
    expect(httpErrorMessage(new Error('x'))).toBeNull();
  });
});
