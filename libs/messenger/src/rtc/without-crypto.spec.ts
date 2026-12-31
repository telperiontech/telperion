import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, Observable } from 'rxjs';

import { FakeChannel } from '../../config/fake-rtc-channel';
import { Listen } from '../listen.decorator';
import { Publish } from '../publish.decorator';
import { Request } from '../request.decorator';
import { Subscribe } from '../subscribe.decorator';
import { RTCMessageClient } from './message-client';
import { RTCMessageHost } from './message-host';
import { RTCMessageService } from './message-service';

class Client extends RTCMessageClient {
  @Request('double')
  double(_value: number): Observable<number> {
    return null!;
  }
}

class Host extends RTCMessageHost {
  @Listen('double')
  double(value: number): number {
    return value * 2;
  }
}

class Peer extends RTCMessageService {
  @Request('double')
  askDouble(_value: number): Observable<number> {
    return null!;
  }

  @Listen('double')
  double(value: number): number {
    return value * 2;
  }

  @Publish('news')
  tell(_value: string): void {}

  @Subscribe('news')
  news(): Observable<string> {
    return null!;
  }
}

/** Asks for the double of 21 and answers as the peer would */
async function ask(channel: FakeChannel, request: () => Observable<number>): Promise<number> {
  const answer = firstValueFrom(request());

  await vi.waitFor(() => expect(channel.sent).toContainEqual(expect.objectContaining({ type: 'request', path: 'double', body: 21 })));

  const { id } = channel.sent.find(({ type }) => type === 'request')!;

  channel.receive(JSON.stringify({ type: 'response', id, body: 42, completed: false }));

  return answer;
}

/** Sends a request as the peer would, and waits for the answer */
async function answered(channel: FakeChannel): Promise<void> {
  channel.receive('{"type":"request","path":"double","body":21,"id":"from-peer"}');

  await vi.waitFor(() => expect(channel.sent).toContainEqual({ type: 'response', id: 'from-peer', body: 42, completed: false }));
}

describe.each([
  ['no global crypto', undefined],
  ['a crypto without getRandomValues', { subtle: {} }],
])('RTC with %s', (_name, crypto) => {
  beforeEach(() => void vi.stubGlobal('crypto', crypto));

  afterEach(() => vi.unstubAllGlobals());

  it('a client sends requests and gets the responses', async () => {
    const channel = new FakeChannel();
    const client = new Client(channel.connection);

    expect(await ask(channel, () => client.double(21))).toBe(42);
  });

  it('a host answers requests', async () => {
    const channel = new FakeChannel();
    const host = new Host(channel.connection);

    await host.ready;
    await answered(channel);
  });

  it('a service keeps requesting and answering after its events failed', async () => {
    const channel = new FakeChannel();
    const peer = new Peer(channel.connection);
    const failed = vi.fn();

    peer.news().subscribe({ error: failed });
    await peer.ready;

    expect(() => peer.tell('hello')).toThrow('crypto.getRandomValues');
    channel.receive('{"type":"event","topic":"news","body":"hello","publisher":"peer"}');
    expect(failed).toHaveBeenCalledOnce();

    expect(await ask(channel, () => peer.askDouble(21))).toBe(42);
    await answered(channel);
    expect(channel.sent.filter(({ type }) => type === 'event')).toEqual([]);
  });
});
