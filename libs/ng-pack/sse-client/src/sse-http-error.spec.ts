import { HttpErrorResponse } from '@angular/common/http';
import { SseResponseError as SseResponseErrorOfSse } from '@telperion/sse';
import { firstValueFrom } from 'rxjs';

import { SseResponseError, sseHttpErrorResponse } from './sse-http-error';

const refused = (body: string | null, init: ResponseInit) => new SseResponseError(new Response(body, init));

describe('sseHttpErrorResponse', () => {
  it('re-exports the SseResponseError of @telperion/sse', () => {
    expect(SseResponseError).toBe(SseResponseErrorOfSse);
  });

  it('reads a JSON body into error', async () => {
    const response = await firstValueFrom(sseHttpErrorResponse(refused(JSON.stringify({ code: 'IdentityKeyInvalid' }), {
      status: 403,
      statusText: 'Forbidden',
      headers: { 'content-type': 'application/json', 'x-request-id': '7' },
    })));

    expect(response).toBeInstanceOf(HttpErrorResponse);
    expect(response).toMatchObject({ status: 403, statusText: 'Forbidden', error: { code: 'IdentityKeyInvalid' } });
    expect(response?.headers.get('x-request-id')).toBe('7');
  });

  it('reads other bodies as text, and an empty one as null', async () => {
    expect((await firstValueFrom(sseHttpErrorResponse(refused('Too many', { status: 429 }))))?.error).toBe('Too many');
    expect((await firstValueFrom(sseHttpErrorResponse(refused(null, { status: 401 }))))?.error).toBeNull();
  });

  it('leaves the body of the original response readable', async () => {
    const error = refused('{"message":"TokenExpired"}', { status: 401 });

    await firstValueFrom(sseHttpErrorResponse(error));
    await expect(error.response.json()).resolves.toEqual({ message: 'TokenExpired' });
  });

  it('emits null for other failures', async () => {
    expect(await firstValueFrom(sseHttpErrorResponse(new TypeError('Failed to fetch')))).toBeNull();
    expect(await firstValueFrom(sseHttpErrorResponse(refused('<html>', { status: 200, headers: { 'content-type': 'text/html' } })))).toBeNull();
  });
});
