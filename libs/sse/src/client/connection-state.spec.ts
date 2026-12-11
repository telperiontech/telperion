import { catchError, concat, EMPTY, firstValueFrom, lastValueFrom, of, take, throwError, toArray } from 'rxjs';

import { EventServer } from '../../testing/event-server';

import { SseClient } from './client';
import { SseResponseError } from './response-error';
import type { SseMessage } from './message';

describe('SseClient connection state', () => {
  const response = new Response(null);
  const event = (data: string, id = '') => ({ type: 'event' as const, event: { type: 'message', data, id } });

  describe('foldState', () => {
    it('should start with connecting, then follow the status', async () => {
      const error = new Error('down');
      const messages = of<SseMessage>({ type: 'open', response }, { type: 'reconnecting', delay: 20, error }, { type: 'open', response });

      expect((await lastValueFrom(messages.pipe(SseClient.foldState(), toArray()))).map(state => state.status)).toEqual([
        { type: 'connecting' },
        { type: 'open', response },
        { type: 'reconnecting', delay: 20, error },
        { type: 'open', response },
        { type: 'closed' },
      ]);
    });

    it('should end with closed and the error, then error', async () => {
      const error = new Error('gone');
      const messages = concat(of<SseMessage>({ type: 'open', response }), throwError(() => error));

      expect(await lastValueFrom(messages.pipe(SseClient.foldState())).catch((thrown: unknown) => thrown)).toBe(error);
      expect((await lastValueFrom(messages.pipe(SseClient.foldState(), catchError(() => EMPTY)))).status).toEqual({ type: 'closed', error });
    });

    it('should keep the last event ID and events in the closed state', async () => {
      const messages = of<SseMessage>({ type: 'open', response }, event('a', '1'));

      expect(await lastValueFrom(messages.pipe(SseClient.foldState({ keep: 1 })))).toEqual({
        status: { type: 'closed' },
        lastEventId: '1',
        events: [{ type: 'message', data: 'a', id: '1' }],
      });
    });

    it('should keep the latest events, newest first, and the last event ID', async () => {
      const messages = of<SseMessage>({ type: 'open', response }, event('a', '1'), event('b', '2'), event('c', '3'));

      expect(await lastValueFrom(messages.pipe(SseClient.foldState({ keep: 2 })))).toEqual({
        status: { type: 'closed' },
        lastEventId: '3',
        events: [
          { type: 'message', data: 'c', id: '3' },
          { type: 'message', data: 'b', id: '2' },
        ],
      });
    });

    it('should keep no events by default, and start from the given last event ID', async () => {
      const states = await lastValueFrom(of<SseMessage>({ type: 'open', response }, event('a', '8')).pipe(SseClient.foldState({ lastEventId: '7' }), toArray()));

      expect(states.map(({ lastEventId, events }) => ({ lastEventId, events }))).toEqual([
        { lastEventId: '7', events: [] },
        { lastEventId: '7', events: [] },
        { lastEventId: '8', events: [] },
        { lastEventId: '8', events: [] },
      ]);
    });
  });

  describe('state', () => {
    let server: EventServer;

    beforeEach(async () => {
      server = new EventServer();
      await server.listen();
    });

    afterEach(() => server.close());

    it('should fold the connection over its reconnections', async () => {
      const client = new SseClient();
      const states = firstValueFrom(client.state(`${server.url}/events`, { lastEventId: '3', keep: 1 }).pipe(take(6), toArray()));
      const first = await server.exchange(0);

      expect(first.request.headers['last-event-id']).toBe('3');
      first.response.end('retry: 20\nid: 4\ndata: a\n\n');
      (await server.exchange(1)).response.write('data: b\n\n');

      expect((await states).map(({ status, lastEventId, events }) => [status.type, lastEventId, events.map(({ data }) => data)])).toEqual([
        ['connecting', '3', []],
        ['open', '3', []],
        ['open', '4', ['a']],
        ['reconnecting', '4', ['a']],
        ['open', '4', ['a']],
        ['open', '4', ['b']],
      ]);
    });

    it('should end with closed when the server ends the stream and reconnection is off', async () => {
      const client = new SseClient();
      const states = lastValueFrom(client.state(`${server.url}/events`, { reconnect: false }).pipe(toArray()));

      (await server.exchange(0)).response.end('data: a\n\n');

      expect((await states).map(({ status }) => status.type)).toEqual(['connecting', 'open', 'open', 'closed']);
    });

    it('should end with closed and the error when the stream fails past reconnection', async () => {
      server.handle = ({ response }) => response.writeHead(403).end();

      const client = new SseClient();
      const failure = await lastValueFrom(client.state(`${server.url}/events`)).catch((error: unknown) => error);
      const closed = await lastValueFrom(client.state(`${server.url}/events`).pipe(catchError(() => EMPTY)));

      expect(failure).toBeInstanceOf(SseResponseError);
      expect(closed.status).toEqual({ type: 'closed', error: expect.any(SseResponseError) });
    });
  });
});
