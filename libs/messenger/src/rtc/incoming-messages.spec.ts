import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Request } from '../request.decorator';
import { Subscribe } from '../subscribe.decorator';
import { RTCMessageClient } from './message-client';
import { RTCMessageHost } from './message-host';

/** An open data channel whose frames the test writes itself, as a peer with another implementation would */
class FakeChannel extends EventTarget {
  readonly readyState = 'open';
  readonly sent: Record<string, unknown>[] = [];

  /** A connection that hands out this channel */
  readonly connection = { createDataChannel: () => this } as unknown as RTCPeerConnection;

  send(text: string): void {
    this.sent.push(JSON.parse(text));
  }

  close(): void {
    this.dispatchEvent(new Event('close'));
  }

  receive(data: unknown): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

class Host extends RTCMessageHost {
  @Listen('double')
  double(value: number): number {
    return value * 2;
  }

  @Subscribe('news')
  news(): Observable<string> {
    return null!;
  }
}

class Client extends RTCMessageClient {
  @Request('double')
  double(_value: number): Observable<number> {
    return null!;
  }
}

const IGNORED: [name: string, frame: unknown][] = [
  ['text that is not JSON', 'not json'],
  ['truncated JSON', '{"type":"request","path":"double"'],
  ['empty text', ''],
  ['null', 'null'],
  ['a number', '42'],
  ['a string', '"request"'],
  ['a boolean', 'true'],
  ['an array', '[{"type":"request","path":"double","body":1,"id":"in-array"}]'],
  ['an object without a type', '{"path":"double","body":1,"id":"no-type"}'],
  ['an unknown type', '{"type":"unknown","path":"double","body":1,"id":"unknown-type"}'],
  ['a type named like an object member', '{"type":"constructor","path":"double","body":1,"id":"member"}'],
  ['a type that is not a string', '{"type":["request"],"path":"double","body":1,"id":"array-type"}'],
  ['an ArrayBuffer', new TextEncoder().encode('{"type":"request","path":"double","body":1,"id":"binary"}').buffer],
  ['a Blob', new Blob(['{"type":"request","path":"double","body":1,"id":"blob"}'])],
];

describe('RTC incoming messages', () => {
  const uncaught = vi.fn((event: ErrorEvent) => event.preventDefault());

  // An error thrown in an event listener reaches the window, not the code that dispatched the event
  beforeEach(() => window.addEventListener('error', uncaught));

  afterEach(() => {
    window.removeEventListener('error', uncaught);
    uncaught.mockClear();
  });

  it.each(IGNORED)('a host ignores %s and answers the next request', async (_name, frame) => {
    const channel = new FakeChannel();
    const host = new Host(channel.connection);

    await host.ready;
    channel.receive(frame);
    channel.receive('{"type":"request","path":"double","body":21,"id":"valid"}');

    await vi.waitFor(() => expect(channel.sent).toEqual([
      { type: 'response', id: 'valid', body: 42, completed: false },
      { type: 'response', id: 'valid', completed: true },
    ]));
    expect(uncaught).not.toHaveBeenCalled();
  });

  it.each(IGNORED)('a client ignores %s and gets the next response', async (_name, frame) => {
    const channel = new FakeChannel();
    const client = new Client(channel.connection);
    const values: number[] = [];

    await client.ready;
    client.double(21).subscribe(value => values.push(value));
    await vi.waitFor(() => expect(channel.sent).toHaveLength(1));

    channel.receive(frame);
    channel.receive(JSON.stringify({ type: 'response', id: channel.sent[0]['id'], body: 42, completed: false }));

    expect(values).toEqual([42]);
    expect(uncaught).not.toHaveBeenCalled();
  });

  it('answers a request without an id', async () => {
    const channel = new FakeChannel();
    const host = new Host(channel.connection);

    await host.ready;
    channel.receive('{"type":"request","path":"double","body":21}');

    await vi.waitFor(() => expect(channel.sent).toEqual([
      { type: 'response', body: 42, completed: false },
      { type: 'response', completed: true },
    ]));
  });

  it('delivers an event', async () => {
    const channel = new FakeChannel();
    const host = new Host(channel.connection);
    const news: string[] = [];

    host.news().subscribe(value => news.push(value));
    await host.ready;
    channel.receive('{"type":"event","topic":"news","body":"hello","publisher":"peer"}');

    expect(news).toEqual(['hello']);
  });
});
