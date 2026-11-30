import { firstValueFrom, lastValueFrom, switchMap, take, tap, throwError, timer, toArray } from 'rxjs';

import { EventServer, type Exchange } from '../../testing/event-server';

import { SseClient } from './client';
import type { SseMessage } from './message';
import { SseResponseError } from './response-error';

describe('SseClient', () => {
  let server: EventServer;
  const fast = { delay: () => 10 };

  beforeEach(async () => {
    server = new EventServer();
    await server.listen();
  });

  afterEach(() => server.close());

  const refuse =
    (status: number) =>
    ({ response }: Exchange) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end('{"message":"no"}');

  it('should send the fetch options and ask for an event stream', async () => {
    const client = new SseClient();
    const subscription = client.connect(`${server.url}/events`, { headers: { authorization: 'Bearer token' } }).subscribe();
    const { request } = await server.exchange(0);

    expect(request.headers).toMatchObject({ accept: 'text/event-stream', authorization: 'Bearer token', 'cache-control': 'no-cache' });
    expect(request.headers['last-event-id']).toBeUndefined();
    subscription.unsubscribe();
  });

  it('should emit open, then the events', async () => {
    const client = new SseClient();
    const messages = firstValueFrom(client.connect(`${server.url}/events`).pipe(take(3), toArray()));
    const { response } = await server.exchange(0);

    response.write('id: 1\nevent: created\ndata: a\n\ndata: b\n\n');

    const [open, ...events] = await messages;

    expect(open).toMatchObject({ type: 'open', response: { status: 200 } });
    expect(events).toEqual([
      { type: 'event', event: { type: 'created', data: 'a', id: '1' } },
      { type: 'event', event: { type: 'message', data: 'b', id: '1' } },
    ]);
  });

  it('should reconnect after the server ends the stream, with Last-Event-ID and its retry time', async () => {
    const client = new SseClient();
    const messages = firstValueFrom(client.connect(`${server.url}/events`, { lastEventId: '3' }).pipe(take(5), toArray()));
    const first = await server.exchange(0);

    expect(first.request.headers['last-event-id']).toBe('3');
    first.response.end('retry: 20\ndata: a\n\nid: 4\n\n');

    const second = await server.exchange(1);

    expect(second.request.headers['last-event-id']).toBe('4');
    second.response.write('data: b\n\n');

    expect(await messages).toEqual([
      expect.objectContaining({ type: 'open' }),
      { type: 'event', event: { type: 'message', data: 'a', id: '3' } },
      { type: 'reconnecting', delay: 20 },
      expect.objectContaining({ type: 'open' }),
      { type: 'event', event: { type: 'message', data: 'b', id: '4' } },
    ]);
  });

  it('should resume ids across connections', async () => {
    const client = new SseClient({ reconnect: fast });
    const events = firstValueFrom(client.events(`${server.url}/events`).pipe(take(2), toArray()));

    (await server.exchange(0)).response.end('id: 9\ndata: a\n\n');
    (await server.exchange(1)).response.write('data: b\n\n');

    expect((await events).map(event => event.id)).toEqual(['9', '9']);
  });

  it('should error with the response, without reconnecting, when it is refused', async () => {
    server.handle = refuse(403);

    const client = new SseClient();
    const error: unknown = await lastValueFrom(client.connect(`${server.url}/events`)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SseResponseError);
    expect((error as SseResponseError).status).toBe(403);
    expect(await (error as SseResponseError).response.json()).toEqual({ message: 'no' });
  });

  it('should refuse responses that are not event streams', async () => {
    server.handle = ({ response }) => response.writeHead(200, { 'content-type': 'text/html' }).end('<html>');

    const client = new SseClient();

    await expect(lastValueFrom(client.connect(`${server.url}/events`))).rejects.toThrow('Expected an event stream, got text/html');
  });

  it('should reconnect after failures `when` allows, with a growing delay, until `count` runs out', async () => {
    server.handle = refuse(401);

    const client = new SseClient({ reconnect: { count: 2, retry: 5, when: error => error instanceof SseResponseError && error.status === 401 } });
    const messages: SseMessage[] = [];
    const error: unknown = await lastValueFrom(client.connect(`${server.url}/events`).pipe(tap(message => messages.push(message)))).catch(
      (e: unknown) => e,
    );

    expect((error as SseResponseError).status).toBe(401);
    expect(messages.map(message => message.type === 'reconnecting' && message.delay)).toEqual([5, 10]);
    expect(messages.every(message => message.type === 'reconnecting' && message.error instanceof SseResponseError)).toBe(true);
  });

  it('should reset the failure count once a connection opens', async () => {
    // Fails before opening, opens and then breaks, fails again: the count of 1 only runs out on the third attempt
    server.handle = (exchange, index) => {
      if (index === 1) {
        EventServer.stream(exchange);
        setTimeout(() => exchange.response.destroy(), 10);
      } else {
        exchange.response.destroy();
      }
    };

    const client = new SseClient({ reconnect: { count: 1, delay: failures => failures } });
    const messages: SseMessage[] = [];
    const error: unknown = await lastValueFrom(client.connect(`${server.url}/events`).pipe(tap(message => messages.push(message)))).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(TypeError);
    expect(messages.map(message => (message.type === 'reconnecting' ? message.delay : message.type))).toEqual([1, 'open', 1]);
  });

  it('should complete when the server ends a stream that does not reconnect', async () => {
    const client = new SseClient({ reconnect: false });
    const events = lastValueFrom(client.events(`${server.url}/events`).pipe(toArray()));

    (await server.exchange(0)).response.end('data: a\n\n');

    expect((await events).map(event => event.data)).toEqual(['a']);
  });

  it('should let a stream reconnect when its client does not', async () => {
    const client = new SseClient({ reconnect: false });
    const events = firstValueFrom(client.events(`${server.url}/events`, { reconnect: fast }).pipe(take(2), toArray()));

    (await server.exchange(0)).response.end('data: a\n\n');
    (await server.exchange(1)).response.write('data: b\n\n');

    expect((await events).map(event => event.data)).toEqual(['a', 'b']);
  });

  it('should run the interceptors in order on every attempt', async () => {
    const calls: string[] = [];
    const tokens = ['first', 'second'];
    let attempts = 0;
    const client = new SseClient({
      reconnect: fast,
      interceptors: [
        (request, next) => {
          calls.push('outer');

          return next({ ...request, url: `${request.url}?attempt=${++attempts}` });
        },
        (request, next) =>
          timer(0).pipe(
            switchMap(() => {
              calls.push('auth');

              return next({ ...request, init: { ...request.init, headers: { authorization: tokens.shift() ?? '' } } });
            }),
          ),
      ],
    });
    const subscription = client.events(`${server.url}/events`).subscribe();
    const first = await server.exchange(0);

    first.response.end();

    const second = await server.exchange(1);

    expect([first.request.headers.authorization, second.request.headers.authorization]).toEqual(['first', 'second']);
    expect([first.request.url, second.request.url]).toEqual(['/events?attempt=1', '/events?attempt=2']);
    expect(calls).toEqual(['outer', 'auth', 'outer', 'auth']);
    subscription.unsubscribe();
  });

  it('should reconnect after an interceptor fails', async () => {
    let attempts = 0;
    const client = new SseClient({
      reconnect: fast,
      interceptors: [(request, next) => (attempts++ === 0 ? throwError(() => new Error('offline')) : next(request))],
    });
    const messages = firstValueFrom(client.connect(`${server.url}/events`).pipe(take(2), toArray()));

    expect(await messages).toEqual([{ type: 'reconnecting', delay: 10, error: new Error('offline') }, expect.objectContaining({ type: 'open' })]);
  });

  it('should abort the request on unsubscribe', async () => {
    const client = new SseClient();
    const subscription = client.events(`${server.url}/events`).subscribe();
    const { request } = await server.exchange(0);
    const closed = new Promise(resolve => request.on('close', resolve));

    subscription.unsubscribe();

    await expect(closed).resolves.toBeUndefined();
  });

  it('should be readable with for await, and abort when the loop ends', async () => {
    const client = new SseClient();
    const read = (async () => {
      const data: string[] = [];

      for await (const event of client.events(`${server.url}/events`)) {
        data.push(event.data);

        if (data.length === 2) break;
      }

      return data;
    })();
    const { request, response } = await server.exchange(0);
    const closed = new Promise(resolve => request.on('close', resolve));

    response.write('data: a\n\ndata: b\n\ndata: c\n\n');

    expect(await read).toEqual(['a', 'b']);
    await expect(closed).resolves.toBeUndefined();
  });
});
