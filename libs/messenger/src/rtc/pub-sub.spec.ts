import { afterEach, describe, expect, it, vi } from 'vitest';
import { filter, firstValueFrom, Observable, timeout } from 'rxjs';

import { Publish } from '../publish.decorator';
import { Subscribe } from '../subscribe.decorator';
import { RTCMessageClient } from './message-client';
import { RTCMessageHost } from './message-host';
import { RTCMessageService } from './message-service';

/** Two local peer connections that exchange ICE candidates */
function peers() {
  const a = new RTCPeerConnection();
  const b = new RTCPeerConnection();

  a.addEventListener('icecandidate', ({ candidate }) => candidate && b.addIceCandidate(candidate));
  b.addEventListener('icecandidate', ({ candidate }) => candidate && a.addIceCandidate(candidate));

  return {
    a,
    b,
    /** Offer/answer once the negotiated channels exist, so the SDP carries the data section */
    async negotiate() {
      await a.setLocalDescription(await a.createOffer());
      await b.setRemoteDescription(a.localDescription!);
      await b.setLocalDescription(await b.createAnswer());
      await a.setRemoteDescription(b.localDescription!);
    },
    close() {
      a.close();
      b.close();
    },
  };
}

function record<T>(values$: Observable<T>): T[] {
  const values: T[] = [];

  values$.subscribe(value => values.push(value));

  return values;
}

const opened = (states$: Observable<RTCDataChannelState>) =>
  firstValueFrom(states$.pipe(filter(state => state === 'open'), timeout(5000)));

class Client extends RTCMessageClient {
  @Publish('up')
  up(_value: string): void {}

  @Subscribe('down')
  down(): Observable<string> {
    return null!;
  }
}

class Host extends RTCMessageHost {
  @Publish('down')
  down(_value: string): void {}

  @Subscribe('up')
  up(): Observable<string> {
    return null!;
  }
}

class Peer extends RTCMessageService {
  @Publish('chat')
  say(_value: string): void {}

  @Subscribe('chat')
  chat(): Observable<string> {
    return null!;
  }
}

describe('RTC pub/sub', () => {
  const pairs: ReturnType<typeof peers>[] = [];

  afterEach(() => pairs.splice(0).forEach(pair => pair.close()));

  function pair() {
    const created = peers();

    pairs.push(created);

    return created;
  }

  it('delivers from a client to a host and back, also when published before the channel opens', async () => {
    const connection = pair();
    const client = new Client(connection.a, 'rtc-pub-sub-client-host');
    const host = new Host(connection.b, 'rtc-pub-sub-client-host');
    const atHost = record(host.up());
    const atClient = record(client.down());

    await Promise.all([client.created, host.created]);

    client.up('early');
    await connection.negotiate();
    await Promise.all([opened(client.readyState$), opened(host.readyState$)]);
    host.down('to client');

    await vi.waitFor(() => {
      expect(atHost).toEqual(['early']);
      expect(atClient).toEqual(['to client']);
    }, { timeout: 5000 });
  });

  it('delivers between two services, without echo', async () => {
    const connection = pair();
    const first = new Peer(connection.a, 'rtc-pub-sub-services');
    const second = new Peer(connection.b, 'rtc-pub-sub-services');
    const atFirst = record(first.chat());
    const atSecond = record(second.chat());

    await Promise.all([first.created, second.created]);
    await connection.negotiate();
    await Promise.all([first.ready, second.ready]);

    first.say('hi');
    second.say('hello');

    await vi.waitFor(() => {
      expect(atFirst).toEqual(['hello']);
      expect(atSecond).toEqual(['hi']);
    }, { timeout: 5000 });
  });

  it('drops an event published after the channel closed, without throwing', async () => {
    const connection = pair();
    const client = new Client(connection.a, 'rtc-pub-sub-closed');
    const host = new Host(connection.b, 'rtc-pub-sub-closed');

    await Promise.all([client.created, host.created]);
    await connection.negotiate();
    await opened(client.readyState$);

    connection.close();
    await firstValueFrom(client.readyState$.pipe(filter(state => state === 'closed'), timeout(5000)));

    const unhandled = vi.fn();

    window.addEventListener('unhandledrejection', unhandled);
    expect(() => client.up('lost')).not.toThrow();
    await new Promise(resolve => setTimeout(resolve, 50));
    window.removeEventListener('unhandledrejection', unhandled);

    expect(unhandled).not.toHaveBeenCalled();
  });
});
