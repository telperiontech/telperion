import { HttpClient, HttpErrorResponse, type HttpEvent, HttpEventType, type HttpResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, lastValueFrom, toArray } from 'rxjs';
import { ReadableStream } from 'node:stream/web';

import type { ApiAuth, ApiFetch } from './api-options';
import { ApiSession } from './api-session';
import { apiInterceptor, provideApi } from './provide-api';

describe('provideApi({ fetch })', () => {
  const fetch = vi.fn<ApiFetch>();
  let client: HttpClient;
  let http: HttpTestingController;
  const answer = (body: BodyInit | null, init?: ResponseInit) => fetch.mockImplementation(async () => new Response(body, init));
  const failure = (url = '@@/a', options = {}) =>
    firstValueFrom(client.get(url, options)).then(() => expect.unreachable(), (error: unknown) => error as HttpErrorResponse);

  beforeEach(() => {
    fetch.mockReset();
    answer('null');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideApi({ services: { '': 'https://api.example.com', work: 'https://work.example.com/' }, fetch }),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends @@ requests with it, and others as before', async () => {
    answer('{"id":7}');

    await expect(firstValueFrom(client.get('@@work/items', { params: { page: 2 } }))).resolves.toEqual({ id: 7 });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://work.example.com/items?page=2']);

    client.get('@/plans').subscribe();
    client.get('https://example.com/').subscribe();
    http.expectOne('https://api.example.com/plans');
    http.expectOne('https://example.com/');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('sends the method, the body and the headers of HttpClient', async () => {
    await firstValueFrom(client.post('@@/items', { name: 'A' }, { headers: { 'X-Tenant': 'acme' }, withCredentials: true }));

    const init = fetch.mock.lastCall![1]!;

    expect(init).toMatchObject({ method: 'POST', body: '{"name":"A"}', credentials: 'include' });
    expect(Object.fromEntries(new Headers(init.headers))).toEqual({
      accept: 'application/json, text/plain, */*',
      'content-type': 'application/json',
      'x-tenant': 'acme',
    });
  });

  it('keeps the headers of the request over its own', async () => {
    await firstValueFrom(client.post('@@/items', 'a,b', { headers: { Accept: 'text/csv', 'Content-Type': 'text/csv' } }));

    expect(Object.fromEntries(new Headers(fetch.mock.lastCall![1]!.headers))).toEqual({ accept: 'text/csv', 'content-type': 'text/csv' });
  });

  it('reads every type of response', async () => {
    answer('texte é', { headers: { 'Content-Type': 'text/plain' } });

    await expect(firstValueFrom(client.get('@@/a', { responseType: 'text' }))).resolves.toBe('texte é');
    expect(new Uint8Array(await firstValueFrom(client.get('@@/a', { responseType: 'arraybuffer' })))).toHaveLength(8);

    const { size, type } = await firstValueFrom(client.get('@@/a', { responseType: 'blob' }));

    expect({ size, type }).toEqual({ size: 8, type: 'text/plain' });
  });

  it.each([
    ['an empty answer', null, { status: 204 }, null],
    ['JSON behind a prefix', ')]}\',\n{"a":1}', {}, { a: 1 }],
  ])('reads %s', async (_, body, init, expected) => {
    answer(body, init);

    await expect(firstValueFrom(client.get('@@/a'))).resolves.toEqual(expected);
  });

  it('gives the response with its status and headers', async () => {
    answer('{}', { status: 201, headers: { ETag: '"1"' } });

    const response: HttpResponse<unknown> = await firstValueFrom(client.get('@@/a', { observe: 'response' }));

    expect(response).toMatchObject({ status: 201, url: 'https://api.example.com/a' });
    expect(response.headers.get('etag')).toBe('"1"');
  });

  it.each([
    ['JSON', '{"code":"Taken"}', { code: 'Taken' }],
    ['text', 'nope', 'nope'],
    ['nothing', null, null],
  ])('fails with a refused request and its body as %s', async (_, body, error) => {
    answer(body, { status: 409, statusText: 'Conflict' });

    expect(await failure()).toMatchObject({ name: 'HttpErrorResponse', status: 409, statusText: 'Conflict', url: 'https://api.example.com/a', error });
  });

  it('fails with a request that got no answer, and with JSON that is none', async () => {
    fetch.mockRejectedValueOnce(new TypeError('offline'));
    expect(await failure()).toMatchObject({ status: 0, url: 'https://api.example.com/a', error: new TypeError('offline') });

    fetch.mockImplementationOnce(() => {
      throw new Error('not allowed');
    });
    expect(await failure()).toMatchObject({ status: 0, error: new Error('not allowed') });

    answer('<p>');
    expect(await failure()).toMatchObject({ status: 200, error: expect.any(SyntaxError) });
  });

  it('reports the progress of a download', async () => {
    fetch.mockImplementation(async () => new Response(new ReadableStream<Uint8Array>({
      start: controller => {
        ['ab', 'c'].forEach(text => controller.enqueue(new TextEncoder().encode(text)));
        controller.close();
      },
    }) as BodyInit, { headers: { 'Content-Length': '3' } }));

    const events = await lastValueFrom(client.get('@@/a', { responseType: 'text', observe: 'events', reportProgress: true }).pipe(toArray<HttpEvent<string>>()));

    expect(events.map(({ type }) => type)).toEqual([
      HttpEventType.Sent, HttpEventType.ResponseHeader, HttpEventType.DownloadProgress, HttpEventType.DownloadProgress, HttpEventType.Response,
    ]);
    expect(events.slice(2, 4)).toMatchObject([{ loaded: 2, total: 3 }, { loaded: 3, total: 3 }]);
    expect(events.at(-1)).toMatchObject({ body: 'abc' });
  });

  it('aborts with its subscriber and after a timeout', async () => {
    fetch.mockImplementation((_, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason as Error));
    }));

    const subscription = client.get('@@/a').subscribe();

    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    subscription.unsubscribe();
    expect(fetch.mock.lastCall![1]!.signal!.aborted).toBe(true);

    expect(await failure('@@/a', { timeout: 5 })).toMatchObject({ status: 0, error: { name: 'TimeoutError' } });
  });

  it('is what ApiSession.fetch gives on, for an app inside this one', async () => {
    await TestBed.inject(ApiSession).fetch('https://api.example.com/b');

    expect(fetch.mock.calls).toEqual([['https://api.example.com/b']]);
  });
});

describe('ApiSession.fetch', () => {
  @Injectable({ providedIn: 'root' })
  class Session implements ApiAuth {
    readonly token = signal<string | null>('old');
    readonly refresh = vi.fn(async () => {
      this.token.set('new');

      return 'new';
    });
    readonly end = vi.fn();

    expired({ error }: HttpErrorResponse) {
      return (error as { code?: string } | null)?.code === 'Expired';
    }
  }

  const sent: { url: string; token: string | null; body: string }[] = [];
  const server = vi.fn<(token: string | null) => Response>();
  let session: ApiSession;
  let auth: Session;

  beforeEach(() => {
    sent.length = 0;
    server.mockReset().mockImplementation(() => new Response('ok'));
    vi.stubGlobal('fetch', async (request: Request) => {
      const token = request.headers.get('Authorization');

      sent.push({ url: request.url, token, body: await request.text() });

      return server(token);
    });
    TestBed.configureTestingModule({ providers: [provideApi({ services: {}, auth: Session })] });
    session = TestBed.inject(ApiSession);
    auth = TestBed.inject(Session);
  });

  afterEach(() => vi.unstubAllGlobals());

  const expired = () => new Response('{"code":"Expired"}', { status: 401 });

  it('adds the token and gives the response', async () => {
    const response = await session.fetch('https://api.example.com/a', { method: 'POST', body: 'text' });

    await expect(response.text()).resolves.toBe('ok');
    expect(sent).toEqual([{ url: 'https://api.example.com/a', token: 'Bearer old', body: 'text' }]);
  });

  it('sends without a token while there is none', async () => {
    auth.token.set(null);
    await session.fetch('https://api.example.com/a');

    expect(sent[0].token).toBeNull();
  });

  it('sends again, with its body, once an expired token is renewed', async () => {
    server.mockImplementation(token => (token === 'Bearer old' ? expired() : new Response('ok')));

    const response = await session.fetch(new Request('https://api.example.com/a', { method: 'POST', body: 'text' }));

    expect(response.status).toBe(200);
    expect(sent.map(({ token, body }) => [token, body])).toEqual([['Bearer old', 'text'], ['Bearer new', 'text']]);
  });

  it('gives a refused response with its body unread, and renews nothing for it', async () => {
    server.mockImplementation(() => new Response('{"code":"Forbidden"}', { status: 403 }));

    const response = await session.fetch('https://api.example.com/a');

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ code: 'Forbidden' });
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it('gives the refused response when the token cannot be renewed', async () => {
    server.mockImplementation(expired);
    auth.refresh.mockRejectedValue(new Error('signed out'));

    const response = await session.fetch('https://api.example.com/a');

    await expect(response.json()).resolves.toEqual({ code: 'Expired' });
    expect(auth.end).toHaveBeenCalledTimes(1);
  });

  it('fails when there is no answer', async () => {
    server.mockImplementation(() => {
      throw new TypeError('offline');
    });

    await expect(session.fetch('https://api.example.com/a')).rejects.toThrow('offline');
  });
});
