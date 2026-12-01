import { filter, firstValueFrom, Observable, timeout } from 'rxjs';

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

/** Records every state */
function record(states$: Observable<RTCDataChannelState>): RTCDataChannelState[] {
  const states: RTCDataChannelState[] = [];

  states$.subscribe(state => states.push(state));

  return states;
}

const reach = (states$: Observable<RTCDataChannelState>, state: RTCDataChannelState) =>
  firstValueFrom(states$.pipe(filter(current => current === state), timeout(5000)));

describe('readyState$', () => {
  const opened: ReturnType<typeof peers>[] = [];

  afterEach(() => opened.splice(0).forEach(pair => pair.close()));

  async function connected(channelName: string) {
    const pair = peers();

    opened.push(pair);

    const client = new RTCMessageClient(pair.a, channelName);
    const host = new RTCMessageHost(pair.b, channelName);

    await Promise.all([client.created, host.created]);
    await pair.negotiate();

    return { pair, client, host };
  }

  it('stays connecting without a connection', async () => {
    const client = new RTCMessageClient();
    const states = record(client.readyState$);

    await new Promise(resolve => setTimeout(resolve, 50));

    expect(states).toEqual(['connecting']);
  });

  it('goes from connecting to open and to closed', async () => {
    const pair = peers();

    opened.push(pair);

    const host = new RTCMessageHost(pair.b, 'states');
    const client = new RTCMessageClient(pair.a, 'states');
    const states = record(host.readyState$);

    await Promise.all([client.created, host.created]);
    await pair.negotiate();
    await reach(host.readyState$, 'open');

    host.terminate();
    await reach(host.readyState$, 'closed');

    expect(states).toEqual(['connecting', 'open', 'closed']);
  });

  it('replays the current state to late subscribers', async () => {
    const { client } = await connected('replay');
    const keep = record(client.readyState$);

    await reach(client.readyState$, 'open');

    expect(await firstValueFrom(client.readyState$)).toBe('open');
    expect(keep.at(-1)).toBe('open');
  });

  it('follows the new channel after initialize()', async () => {
    const { client, host } = await connected('again');
    const states = record(client.readyState$);

    await reach(client.readyState$, 'open');

    const next = peers();

    opened.push(next);
    client.initialize(next.a);
    host.initialize(next.b);
    await reach(client.readyState$, 'connecting');
    await Promise.all([client.created, host.created]);
    await next.negotiate();
    await reach(client.readyState$, 'open');

    expect(states[0]).toBe('connecting');
    expect(states.indexOf('open')).toBeLessThan(states.lastIndexOf('connecting'));
    expect(states.at(-1)).toBe('open');
  });

  it('is available on RTCMessageService', async () => {
    const pair = peers();

    opened.push(pair);

    const a = new RTCMessageService(pair.a, 'service');
    const b = new RTCMessageService(pair.b, 'service');

    await Promise.all([a.created, b.created]);
    await pair.negotiate();

    await expect(reach(a.readyState$, 'open')).resolves.toBe('open');
    await expect(reach(b.readyState$, 'open')).resolves.toBe('open');
  });
});
