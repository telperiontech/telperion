import { HttpClient, type HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, type ObservableInput, Subject } from 'rxjs';

import type { ApiAuth } from './api-options';
import { apiInterceptor, provideApi } from './provide-api';

/** A session that hands its token over asynchronously, e.g. from a host app */
@Injectable({ providedIn: 'root' })
class AsyncSession implements ApiAuth {
  readonly current = signal<string | null>('old');
  readonly refreshes = new Subject<string>();
  readonly refresh = vi.fn(() => this.refreshes);
  readonly end = vi.fn();
  readonly token = vi.fn((): ObservableInput<string | null | undefined> => Promise.resolve(this.current()));
}

const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };
/** Lets pending promises settle */
const settled = () => new Promise(resolve => setTimeout(resolve));

describe('apiInterceptor with an asynchronous token', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let session: AsyncSession;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideApi({ services: { '': 'https://api.example.com/' }, auth: AsyncSession }),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    session = TestBed.inject(AsyncSession);
  });

  afterEach(() => http.verify());

  /** Subscribes, so the request is sent, and keeps its outcome */
  function send(url: string) {
    const outcome = { value: undefined as unknown, error: undefined as unknown };

    client.get(url).subscribe({ next: value => (outcome.value = value), error: error => (outcome.error = error) });

    return outcome;
  }

  const authorization = (url: string) => http.expectOne(url).request.headers.get('Authorization');

  it('waits for a Promise and sends its value', async () => {
    send('@@/projects');
    http.expectNone(() => true);

    await settled();
    expect(authorization('https://api.example.com/projects')).toBe('Bearer old');
  });

  it('sends no token for a Promise of null', async () => {
    session.current.set(null);
    send('@@/projects');

    await settled();
    expect(authorization('https://api.example.com/projects')).toBeNull();
  });

  it('uses only the first value of an Observable', () => {
    const tokens = new Subject<string>();

    session.token.mockReturnValue(tokens);
    send('@@/projects');
    http.expectNone(() => true);

    tokens.next('first');
    tokens.next('second');

    expect(authorization('https://api.example.com/projects')).toBe('Bearer first');
    expect(tokens.observed).toBe(false);
  });

  it('sends no token for an Observable that completes without a value', () => {
    session.token.mockReturnValue(EMPTY);
    send('@@/projects');

    expect(authorization('https://api.example.com/projects')).toBeNull();
  });

  it('fails the request when the token fails, without ending the session', async () => {
    const error = new Error('host unreachable');

    session.token.mockReturnValue(Promise.reject(error));

    const outcome = send('@@/projects');

    await settled();
    http.expectNone(() => true);
    expect(outcome.error).toBe(error);
    expect(session.end).not.toHaveBeenCalled();
  });

  it('refreshes once for requests that fail together and sends them again with the new token', async () => {
    const a = send('@@/a');
    const b = send('@@/b');

    await settled();
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
    http.expectOne('https://api.example.com/b').flush(null, UNAUTHORIZED);

    await settled();
    expect(session.refresh).toHaveBeenCalledTimes(1);

    session.current.set('new');
    session.refreshes.next('new');

    const retries = http.match(() => true);
    expect(retries.map(request => [request.request.url, request.request.headers.get('Authorization')])).toEqual([
      ['https://api.example.com/a', 'Bearer new'],
      ['https://api.example.com/b', 'Bearer new'],
    ]);
    retries.forEach(request => request.flush(['ok']));

    expect([a.value, b.value]).toEqual([['ok'], ['ok']]);
    expect(session.end).not.toHaveBeenCalled();
  });

  it('uses a token another request renewed meanwhile without refreshing', async () => {
    send('@@/a');
    await settled();

    session.current.set('renewed');
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
    await settled();

    expect(session.refresh).not.toHaveBeenCalled();
    expect(authorization('https://api.example.com/a')).toBe('Bearer renewed');
  });

  it('fails with the token error when reading the current token for a retry fails, without ending the session', async () => {
    const outcome = send('@@/a');
    const error = new Error('host unreachable');

    await settled();
    session.token.mockReturnValue(Promise.reject(error));
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
    await settled();

    expect(outcome.error).toBe(error);
    expect(session.refresh).not.toHaveBeenCalled();
    expect(session.end).not.toHaveBeenCalled();
  });

  it('ends the session when the new token is rejected too', async () => {
    const outcome = send('@@/a');

    await settled();
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);
    await settled();
    session.refreshes.next('new');
    http.expectOne('https://api.example.com/a').flush(null, UNAUTHORIZED);

    expect(session.end).toHaveBeenCalledTimes(1);
    expect((outcome.error as HttpErrorResponse).status).toBe(401);
  });
});
