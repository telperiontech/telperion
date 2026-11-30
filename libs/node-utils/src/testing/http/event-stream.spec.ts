import { createServer, type IncomingHttpHeaders, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { firstValueFrom, take, toArray } from 'rxjs';

import { EventStream } from './event-stream';

/**
 * A server whose open event streams a test writes to
 */
class EventServer {
  readonly responses: ServerResponse[] = [];
  readonly requests: IncomingHttpHeaders[] = [];
  readonly #server: Server;

  constructor() {
    this.#server = createServer((request, response) => {
      this.requests.push(request.headers);

      if (request.url === '/denied') {
        response.writeHead(401).end();

        return;
      }

      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.flushHeaders();
      this.responses.push(response);
    });
  }

  get url(): string {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
  }

  listen(): Promise<void> {
    return new Promise(resolve => this.#server.listen(0, '127.0.0.1', resolve));
  }

  /**
   * Writes to the latest stream
   */
  write(text: string): void {
    this.responses.at(-1)?.write(text);
  }

  close(): Promise<void> {
    this.responses.forEach(response => response.destroy());
    this.#server.closeAllConnections();

    return new Promise(resolve => this.#server.close(() => resolve()));
  }
}

describe('EventStream', () => {
  let server: EventServer;
  let streams: EventStream[];
  const open = (...args: Parameters<typeof EventStream.open>) =>
    EventStream.open(...args).then(stream => {
      streams.push(stream);

      return stream;
    });

  beforeEach(async () => {
    server = new EventServer();
    streams = [];
    await server.listen();
  });

  afterEach(async () => {
    await Promise.all(streams.map(stream => stream.close()));
    await server.close();
  });

  it('should send the headers and ask for an event stream', async () => {
    const stream = await open(`${server.url}/events`, { headers: { authorization: 'Bearer token' } });

    expect(stream.response.status).toBe(200);
    expect(server.requests[0]).toMatchObject({ accept: 'text/event-stream', authorization: 'Bearer token' });
  });

  it('should keep an accept header given in the options', async () => {
    await open(`${server.url}/events`, { headers: { Accept: 'text/event-stream; q=1' } });

    expect(server.requests[0].accept).toBe('text/event-stream; q=1');
  });

  it('should expose the response of failed requests', async () => {
    const stream = await open(`${server.url}/denied`);

    expect(stream.response.status).toBe(401);
    await expect(stream.next(1, 1_000)).rejects.toThrow('The stream ended after 0 of 1 events');
  });

  it('should wait for events that arrive later', async () => {
    const stream = await open(`${server.url}/events`);
    const events = stream.next(2);

    server.write('id: 1\nevent: item.created\ndata: {"id":"a"}\n\n');
    setTimeout(() => server.write('id: 2\ndata: second\n\n'), 20);

    expect(await events).toEqual([
      { id: '1', type: 'item.created', data: '{"id":"a"}' },
      { id: '2', type: 'message', data: 'second' },
    ]);
  });

  it('should count events from the start of the stream', async () => {
    const stream = await open(`${server.url}/events`);

    server.write('data: 1\n\ndata: 2\n\ndata: 3\n\n');

    expect((await stream.next(1)).map(event => event.data)).toEqual(['1']);
    expect((await stream.next(3)).map(event => event.data)).toEqual(['1', '2', '3']);
  });

  it('should parse multi-line data, missing spaces and fields without a value', async () => {
    const stream = await open(`${server.url}/events`);

    server.write('event:update\ndata: first line\ndata:second line\ndata\n\n');

    expect(await stream.next(1)).toEqual([{ id: '', type: 'update', data: 'first line\nsecond line\n' }]);
  });

  it('should skip comments and blocks without data, keeping their id for later events', async () => {
    const stream = await open(`${server.url}/events`);

    server.write(': keep-alive\n\nevent: ping\n\nid: 5\n\ndata: real\n\n');

    expect(await stream.next(1)).toEqual([{ id: '5', type: 'message', data: 'real' }]);
    await expect(stream.next(2, 100)).rejects.toThrow('Got 1 of 2 events in 100 ms');
  });

  it('should leave ignored events out', async () => {
    const stream = await open(`${server.url}/events`, { ignore: event => event.type === 'ping' });

    server.write('event: ping\ndata: \n\ndata: real\n\n');

    expect((await stream.next(1)).map(event => event.data)).toEqual(['real']);
  });

  it('should join events split across chunks, with any line ending', async () => {
    const stream = await open(`${server.url}/events`);
    const chunks = ['data: o', 'ne\r', '\n\r', '\ndata: two\r\r', 'data: three\n', '\n'];

    chunks.forEach((chunk, index) => setTimeout(() => server.write(chunk), index * 10));

    expect((await stream.next(3)).map(event => event.data)).toEqual(['one', 'two', 'three']);
  });

  it('should replay every event on events$', async () => {
    const stream = await open(`${server.url}/events`);

    server.write('data: 1\n\ndata: 2\n\n');
    await stream.next(2);

    expect((await firstValueFrom(stream.events$.pipe(take(2), toArray()))).map(event => event.data)).toEqual(['1', '2']);
  });

  it('should reject when the stream ends first', async () => {
    const stream = await open(`${server.url}/events`);

    server.write('data: only\n\n');
    server.responses[0].end();

    await expect(stream.next(2)).rejects.toThrow('The stream ended after 1 of 2 events');
  });

  it('should stop reading on close', async () => {
    const stream = await open(`${server.url}/events`);
    const closed = new Promise(resolve => server.responses[0].on('close', resolve));

    await stream.close();
    await closed;

    await expect(stream.next(1, 1_000)).rejects.toThrow('The stream ended after 0 of 1 events');
  });
});
