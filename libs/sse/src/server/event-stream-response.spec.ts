import { firstValueFrom, from, NEVER, Observable, of, Subject, throwError, toArray } from 'rxjs';

import { EventStreamParser } from '../parser/event-stream-parser';
import { EventStreamResponse } from './event-stream-response';

describe('EventStreamResponse', () => {
  it('has the event stream headers', () => {
    const response = EventStreamResponse.from(of('data: x\n\n'));

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('keeps the status and headers given, which win over its own', () => {
    const response = EventStreamResponse.from(of(), {
      status: 201,
      headers: { 'cache-control': 'no-cache', 'x-request-id': 'abc' },
    });

    expect(response.status).toBe(201);
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(response.headers.get('x-request-id')).toBe('abc');
  });

  it('writes text chunks as they are, and items in the event stream format, as UTF-8', async () => {
    const response = EventStreamResponse.from(
      of(': hello\n\n', { type: 'retry' as const, retry: 1000 }, { type: 'event' as const, event: { type: 'tree', data: 'Telperion 🌳', id: 1 } }),
    );

    await expect(response.text()).resolves.toBe(': hello\n\nretry: 1000\n\nevent: tree\ndata: Telperion 🌳\nid: 1\n\n');
  });

  it('streams chunks as the Observable emits them, and ends when it completes', async () => {
    const body$ = new Subject<string>();
    const reader = EventStreamResponse.from(body$).body!.pipeThrough(new TextDecoderStream()).getReader();

    body$.next('data: 1\n\n');
    await expect(reader.read()).resolves.toEqual({ value: 'data: 1\n\n', done: false });

    body$.next('data: 2\n\n');
    await expect(reader.read()).resolves.toEqual({ value: 'data: 2\n\n', done: false });

    body$.complete();
    await expect(reader.read()).resolves.toEqual({ value: undefined, done: true });
  });

  it('breaks off the body when the Observable errors', async () => {
    const error = new Error('lost');

    await expect(EventStreamResponse.from(throwError(() => error)).text()).rejects.toBe(error);
  });

  it('unsubscribes when the client aborts', async () => {
    let unsubscribed = false;
    const response = EventStreamResponse.from(new Observable<string>(() => () => {
      unsubscribed = true;
    }));

    await response.body!.cancel();

    expect(unsubscribed).toBe(true);
  });

  it('is read by the parser as written', async () => {
    const response = EventStreamResponse.from(of({ type: 'event' as const, event: { data: 'a\nb', id: 'z' } }));
    const items = await firstValueFrom(from(response.body!.pipeThrough(new TextDecoderStream())).pipe(EventStreamParser.parse(), toArray()));

    expect(items).toEqual([{ type: 'event', event: { type: 'message', data: 'a\nb', id: 'z' } }]);
  });

  it('stays open while the Observable does', async () => {
    const reader = EventStreamResponse.from(NEVER).body!.getReader();
    const result = await Promise.race([reader.read(), new Promise(resolve => setTimeout(() => resolve('open'), 10))]);

    expect(result).toBe('open');
    await reader.cancel();
  });
});
