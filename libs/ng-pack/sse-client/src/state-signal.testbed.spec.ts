import { TestBed } from '@angular/core/testing';
import type { SseConnectionMessage } from '@telperion/sse';
import { NEVER, of, throwError } from 'rxjs';

import { withSseInterceptors, withSseReconnect } from './features';
import { provideSseClient } from './provider';
import { sseStateSignal } from './state-signal';

describe('sseStateSignal', () => {
  const response = new Response(null);
  const event = (data: string, id: string): SseConnectionMessage => ({ type: 'event', event: { type: 'message', data, id } });

  it('should start with connecting while no connection is accepted', () => {
    TestBed.configureTestingModule({ providers: [provideSseClient(withSseInterceptors(() => NEVER))] });

    const state = TestBed.runInInjectionContext(() => sseStateSignal('/events', { lastEventId: '2' }));

    expect(state()).toEqual({ status: { type: 'connecting' }, lastEventId: '2', events: [] });
  });

  it('should hold the last event ID and the latest events, and closed once the stream ended', () => {
    TestBed.configureTestingModule({
      providers: [
        provideSseClient(
          withSseInterceptors(() => of<SseConnectionMessage>({ type: 'open', response }, event('a', '1'), event('b', '2'), event('c', '3'))),
          withSseReconnect(false),
        ),
      ],
    });

    const state = TestBed.runInInjectionContext(() => sseStateSignal('/events', { keep: 2 }));

    expect(state()).toEqual({
      status: { type: 'closed' },
      lastEventId: '3',
      events: [
        { type: 'message', data: 'c', id: '3' },
        { type: 'message', data: 'b', id: '2' },
      ],
    });
  });

  it('should hold closed with the error once the stream failed, without throwing', () => {
    const error = new Error('down');

    TestBed.configureTestingModule({ providers: [provideSseClient(withSseInterceptors(() => throwError(() => error)), withSseReconnect(false))] });

    const state = TestBed.runInInjectionContext(() => sseStateSignal('/events'));

    expect(state().status).toEqual({ type: 'closed', error });
  });
});
