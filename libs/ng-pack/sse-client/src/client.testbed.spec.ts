import { inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SseConnectionMessage, SseInterceptorFn, SseRequest } from '@telperion/sse';
import { firstValueFrom, lastValueFrom, of, take, toArray } from 'rxjs';

import { SseClient } from './client';
import { withBaseInit, withSseInterceptors, withSseReconnect } from './features';
import { SSE_INTERCEPTORS } from './interceptor';
import { provideSseClient } from './provider';

const PREFIX = new InjectionToken<string>('PREFIX');

describe('SseClient (ng-pack)', () => {
  let requests: SseRequest[];
  /** Answers every attempt without a network: an open response, then the given events */
  const server =
    (body: string): SseInterceptorFn =>
    request => {
      requests.push(request);

      return of<SseConnectionMessage>(
        { type: 'open', response: new Response(null) },
        ...body.split('|').map(data => {
          const [type, value] = data.split(':');

          // As the parser does, events carry the last event ID the attempt started from
          return { type: 'event' as const, event: { type, data: value, id: request.lastEventId ?? '' } };
        }),
      );
    };

  beforeEach(() => (requests = []));

  it('should emit the data of message events, with interceptors running in the injection context', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PREFIX, useValue: 'https://api.example.com' },
        provideSseClient(
          withSseInterceptors((request, next) => next({ ...request, url: `${inject(PREFIX)}${request.url}` }), server('message:a|ping:|message:b')),
          withSseReconnect(false),
        ),
      ],
    });

    expect(await lastValueFrom(TestBed.inject(SseClient).start('/events').pipe(toArray()))).toEqual(['a', 'b']);
    expect(requests.map(request => request.url)).toEqual(['https://api.example.com/events']);
  });

  it('should run class-based interceptors from SSE_INTERCEPTORS before functional ones', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SSE_INTERCEPTORS,
          useValue: { sseIntercept: (request: SseRequest, next: (request: SseRequest) => never) => next({ ...request, url: `${request.url}?class` }) },
          multi: true,
        },
        provideSseClient(withSseInterceptors((request, next) => next({ ...request, url: `${request.url}&fn` }), server('message:a')), withSseReconnect(false)),
      ],
    });

    await lastValueFrom(TestBed.inject(SseClient).start('/events'));

    expect(requests.map(request => request.url)).toEqual(['/events?class&fn']);
  });

  it('should merge base init options under per-call ones, header by header', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSseClient(
          withBaseInit({ credentials: 'include', headers: { 'x-client': 'web', authorization: 'base' } }),
          withSseInterceptors(server('message:a')),
          withSseReconnect(false),
        ),
      ],
    });

    await lastValueFrom(TestBed.inject(SseClient).start('/events', { headers: { authorization: 'Bearer token' } }));

    expect(requests[0].init).toEqual({ credentials: 'include', headers: { 'x-client': 'web', authorization: 'Bearer token' } });
  });

  it('should reconnect with Last-Event-ID by default', async () => {
    TestBed.configureTestingModule({
      providers: [provideSseClient(withSseInterceptors(server('message:a')), withSseReconnect({ delay: () => 0 }))],
    });

    const messages = await firstValueFrom(TestBed.inject(SseClient).connect('/events', { lastEventId: '4' }).pipe(take(4), toArray()));

    expect(messages.map(message => message.type)).toEqual(['open', 'event', 'reconnecting', 'open']);
    expect(requests.map(request => request.lastEventId)).toEqual(['4', '4']);
  });
});
