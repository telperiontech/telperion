import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, Observable, of, toArray } from 'rxjs';

import { Listen } from '../listen.decorator';
import { Publish } from '../publish.decorator';
import { Request } from '../request.decorator';
import { Subscribe } from '../subscribe.decorator';
import { BroadcastMessageClient } from './message-client';
import { BroadcastMessageHost } from './message-host';
import { BroadcastMessageService } from './message-service';

describe('Broadcast pub/sub', () => {
  const channelName = 'broadcast-pub-sub-spec';
  const hosts: BroadcastMessageHost[] = [];

  afterEach(() => {
    hosts.splice(0).forEach(host => host.terminate());
  });

  function record<T>(values$: Observable<T>): T[] {
    const values: T[] = [];

    values$.subscribe(value => values.push(value));

    return values;
  }

  class Stats extends BroadcastMessageService {
    @Publish('stats')
    publish(_bytes: number): void {}

    @Subscribe('stats')
    stats(): Observable<number> {
      return null!;
    }

    @Request('ping')
    ping(_value: string): Observable<string> {
      return null!;
    }

    @Listen('ping')
    pong(value: string) {
      return of(`pong:${value}`);
    }
  }

  function service() {
    const created = new Stats(channelName);

    hosts.push(created);

    return created;
  }

  it('fans an event out to every other service, and not back to the publisher', async () => {
    const publisher = service();
    const first = record(service().stats());
    const second = record(service().stats());
    const echoed = record(publisher.stats());

    publisher.publish(42);

    await vi.waitFor(() => {
      expect(first).toEqual([42]);
      expect(second).toEqual([42]);
    });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(echoed).toEqual([]);
  });

  it('delivers from a client to a host, and from a host to a client', async () => {
    class Client extends BroadcastMessageClient {
      @Publish('up')
      up(_value: string): void {}

      @Subscribe('down')
      down(): Observable<string> {
        return null!;
      }
    }

    class Host extends BroadcastMessageHost {
      @Publish('down')
      down(_value: string): void {}

      @Subscribe('up')
      up(): Observable<string> {
        return null!;
      }
    }

    const client = new Client(channelName);
    const host = new Host(channelName);

    hosts.push(host);

    const atHost = record(host.up());
    const atClient = record(client.down());

    client.up('to host');
    host.down('to client');

    await vi.waitFor(() => {
      expect(atHost).toEqual(['to host']);
      expect(atClient).toEqual(['to client']);
    });
  });

  it('keeps requests working next to events', async () => {
    const pinger = service();

    service();

    expect(await firstValueFrom(pinger.ping('a').pipe(toArray()))).toEqual(['pong:a']);
  });
});
