import { firstValueFrom, lastValueFrom, of, take, toArray } from 'rxjs';

import { EventServer } from '../../testing/event-server';

import { SseClient } from './client';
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
      ]);
    });

    it('should keep the latest events, newest first, and the last event ID', async () => {
      const messages = of<SseMessage>({ type: 'open', response }, event('a', '1'), event('b', '2'), event('c', '3'));

      expect(await lastValueFrom(messages.pipe(SseClient.foldState({ keep: 2 })))).toEqual({
        status: { type: 'open', response },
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
  });
});
