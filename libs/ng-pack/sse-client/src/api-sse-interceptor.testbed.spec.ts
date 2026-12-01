import { HttpClient, type HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type ApiAuth, apiInterceptor, type ApiOptions, provideApi } from '@telperion/ng-pack/http';
import { type SseConnectionMessage, type SseInterceptorFn, type SseRequest, SseResponseError } from '@telperion/sse';
import { lastValueFrom, type Observable, of, Subject, take, tap, throwError, toArray } from 'rxjs';

import { SseClient } from './client';
import { withApiServices, withSseInterceptors, withSseReconnect } from './features';
import { provideSseClient } from './provider';

@Injectable({ providedIn: 'root' })
class Session implements ApiAuth {
  readonly current = signal<string | null>('old');
  readonly refreshes = new Subject<string>();
  readonly refresh = vi.fn(() => this.refreshes);
  readonly end = vi.fn();

  token() {
    return this.current();
  }
}

@Injectable({ providedIn: 'root' })
class TokenExpiredSession extends Session {
  expired(error: HttpErrorResponse) {
    return (error.error as { message?: string } | null)?.message === 'TokenExpired';
  }
}

type Answer = (request: SseRequest) => Observable<SseConnectionMessage>;

/** An accepted connection with one message */
const accepted: Answer = request => of<SseConnectionMessage>(
  { type: 'open', response: new Response(null) },
  { type: 'event', event: { type: 'message', data: request.url, id: '' } },
);
/** A refused connection */
const refused = (status: number, body: unknown = null): Answer => () =>
  throwError(() => new SseResponseError(new Response(body === null ? null : JSON.stringify(body), { status })));

describe('withApiServices', () => {
  let requests: SseRequest[];
  let answers: Answer[];
  /** Answers each attempt with the next answer, then accepts; keeps the requests */
  const server: SseInterceptorFn = request => {
    requests.push(request);

    return (answers.shift() ?? accepted)(request);
  };

  function setup(options: Partial<ApiOptions> = {}, ...providers: unknown[]) {
    TestBed.configureTestingModule({
      providers: [
        provideApi({ services: { '': 'https://api.example.com/', billing: 'https://billing.example.com' }, auth: Session, ...options }),
        provideSseClient(withApiServices(), withSseInterceptors(server), withSseReconnect(false)),
        ...(providers as []),
      ],
    });

    return TestBed.inject(SseClient);
  }

  const authorization = (request: SseRequest) => new Headers(request.init.headers).get('authorization');

  beforeEach(() => {
    requests = [];
    answers = [];
  });

  it('sends @@ streams to their service with the token, @ streams without it, and other URLs unchanged', async () => {
    const client = setup();

    await lastValueFrom(client.start('@@/events?topic=a', { headers: { 'x-client': 'web' } }));
    await lastValueFrom(client.start('@@billing/events'));
    await lastValueFrom(client.start('@/public'));
    await lastValueFrom(client.start('https://example.com/@@/x'));

    expect(requests.map(request => [request.url, authorization(request)])).toEqual([
      ['https://api.example.com/events?topic=a', 'Bearer old'],
      ['https://billing.example.com/events', 'Bearer old'],
      ['https://api.example.com/public', null],
      ['https://example.com/@@/x', null],
    ]);
    expect(new Headers(requests[0].init.headers).get('x-client')).toBe('web');
  });

  it('waits for an asynchronous base URL', async () => {
    const baseUrl = new Subject<string>();
    const client = setup({ services: { '': () => baseUrl } });
    const done = lastValueFrom(client.start('@/events'));

    expect(requests).toEqual([]);

    baseUrl.next('https://api.example.com');
    await done;
    expect(requests.map(request => request.url)).toEqual(['https://api.example.com/events']);
  });

  it('sends the current token on every reconnection', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideApi({ services: { '': 'https://api.example.com' }, auth: Session }),
        provideSseClient(withApiServices(), withSseInterceptors(server), withSseReconnect({ delay: () => 0 })),
      ],
    });

    const session = TestBed.inject(Session);

    await lastValueFrom(TestBed.inject(SseClient).connect('@@/events').pipe(
      tap(message => message.type === 'open' && session.current.set('new')),
      take(4),
      toArray(),
    ));

    expect(requests.map(authorization)).toEqual(['Bearer old', 'Bearer new']);
  });

  it('fails streams to unknown services', async () => {
    await expect(lastValueFrom(setup().start('@@shop/events'))).rejects.toThrow(`Unknown API service 'shop'`);
  });

  it('needs provideApi()', () => {
    TestBed.configureTestingModule({ providers: [provideSseClient(withApiServices())] });

    expect(() => TestBed.inject(SseClient)).toThrow('withApiServices() needs provideApi');
  });

  describe('expired tokens', () => {
    it('refreshes once and connects again with the new token', async () => {
      const client = setup({ auth: TokenExpiredSession });
      const session = TestBed.inject(TokenExpiredSession);

      answers = [refused(401, { message: 'TokenExpired' })];

      const data = lastValueFrom(client.start('@@/events').pipe(toArray()));

      await vi.waitFor(() => expect(session.refresh).toHaveBeenCalledTimes(1));
      session.current.set('new');
      session.refreshes.next('new');

      expect(await data).toEqual(['https://api.example.com/events']);
      expect(requests.map(authorization)).toEqual(['Bearer old', 'Bearer new']);
      expect(session.end).not.toHaveBeenCalled();
    });

    it('shares the refresh with HttpClient requests', async () => {
      const client = setup({}, provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting());
      const http = TestBed.inject(HttpTestingController);
      const session = TestBed.inject(Session);

      TestBed.inject(HttpClient).get('@@/projects').subscribe();
      http.expectOne('https://api.example.com/projects').flush(null, { status: 401, statusText: 'Unauthorized' });

      answers = [refused(401)];

      const data = lastValueFrom(client.start('@@/events'));

      await vi.waitFor(() => expect(requests).toHaveLength(1));
      await new Promise(resolve => setTimeout(resolve));
      session.refreshes.next('new');

      await data;
      expect(session.refresh).toHaveBeenCalledTimes(1);
      expect(authorization(requests[1])).toBe('Bearer new');
      expect(http.expectOne('https://api.example.com/projects').request.headers.get('Authorization')).toBe('Bearer new');
      http.verify();
    });

    it('ends the session when the new token is refused too', async () => {
      const client = setup();
      const session = TestBed.inject(Session);

      answers = [refused(401), refused(401)];

      const data = lastValueFrom(client.start('@@/events'));

      await vi.waitFor(() => expect(session.refresh).toHaveBeenCalledTimes(1));
      session.refreshes.next('new');

      await expect(data).rejects.toBeInstanceOf(SseResponseError);
      expect(session.end).toHaveBeenCalledTimes(1);
    });

    it('passes other refusals through', async () => {
      const client = setup({ auth: TokenExpiredSession });
      const session = TestBed.inject(TokenExpiredSession);

      answers = [refused(401, { message: 'NoAccess' }), refused(403)];

      await expect(lastValueFrom(client.start('@@/a'))).rejects.toMatchObject({ status: 401 });
      await expect(lastValueFrom(client.start('@@/b'))).rejects.toMatchObject({ status: 403 });
      expect(session.refresh).not.toHaveBeenCalled();
      expect(session.end).not.toHaveBeenCalled();
    });
  });
});
