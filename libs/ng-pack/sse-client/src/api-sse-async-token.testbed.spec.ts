import { Injectable, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { type ApiAuth, provideApi } from '@telperion/ng-pack/http';
import { type SseConnectionMessage, type SseInterceptorFn, type SseRequest, SseResponseError } from '@telperion/sse';
import { lastValueFrom, type Observable, type ObservableInput, of, Subject, throwError, toArray } from 'rxjs';

import { SseClient } from './client';
import { withApiServices, withSseInterceptors, withSseReconnect } from './features';
import { provideSseClient } from './provider';

/** A session that hands its token over asynchronously, e.g. from a host app */
@Injectable({ providedIn: 'root' })
class AsyncSession implements ApiAuth {
  readonly current = signal<string | null>('old');
  readonly refreshes = new Subject<string>();
  readonly refresh = vi.fn(() => this.refreshes);
  readonly end = vi.fn();
  readonly token = vi.fn((): ObservableInput<string | null | undefined> => Promise.resolve(this.current()));
}

type Answer = (request: SseRequest) => Observable<SseConnectionMessage>;

/** An accepted connection with one message */
const accepted: Answer = request => of<SseConnectionMessage>(
  { type: 'open', response: new Response(null) },
  { type: 'event', event: { type: 'message', data: request.url, id: '' } },
);
/** A refused connection */
const refused = (status: number): Answer => () => throwError(() => new SseResponseError(new Response(null, { status })));

describe('withApiServices with an asynchronous token', () => {
  let requests: SseRequest[];
  let answers: Answer[];
  /** Answers each attempt with the next answer, then accepts; keeps the requests */
  const server: SseInterceptorFn = request => {
    requests.push(request);

    return (answers.shift() ?? accepted)(request);
  };
  const authorization = (request: SseRequest) => new Headers(request.init.headers).get('authorization');
  let client: SseClient;
  let session: AsyncSession;

  beforeEach(() => {
    requests = [];
    answers = [];
    TestBed.configureTestingModule({
      providers: [
        provideApi({ services: { '': 'https://api.example.com/' }, auth: AsyncSession }),
        provideSseClient(withApiServices(), withSseInterceptors(server), withSseReconnect(false)),
      ],
    });
    client = TestBed.inject(SseClient);
    session = TestBed.inject(AsyncSession);
  });

  it('connects with the resolved token', async () => {
    await lastValueFrom(client.start('@@/events'));

    expect(requests.map(authorization)).toEqual(['Bearer old']);
  });

  it('connects without a token for a Promise of null', async () => {
    session.current.set(null);
    await lastValueFrom(client.start('@@/events'));

    expect(requests.map(authorization)).toEqual([null]);
  });

  it('refreshes once and connects again with the new token', async () => {
    answers = [refused(401)];

    const data = lastValueFrom(client.start('@@/events').pipe(toArray()));

    await vi.waitFor(() => expect(session.refresh).toHaveBeenCalledTimes(1));
    session.current.set('new');
    session.refreshes.next('new');

    expect(await data).toEqual(['https://api.example.com/events']);
    expect(requests.map(authorization)).toEqual(['Bearer old', 'Bearer new']);
    expect(session.end).not.toHaveBeenCalled();
  });

  it('fails the stream when the token fails, without ending the session', async () => {
    const error = new Error('host unreachable');

    session.token.mockReturnValue(Promise.reject(error));

    await expect(lastValueFrom(client.start('@@/events'))).rejects.toBe(error);
    expect(requests).toEqual([]);
    expect(session.end).not.toHaveBeenCalled();
  });
});
