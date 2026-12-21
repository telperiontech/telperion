import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Observable } from 'rxjs';

import { Publish } from '../publish.decorator';
import { Subscribe } from '../subscribe.decorator';
import { WorkerMessageClient } from './message-client';
import { WorkerMessageHost } from './message-host';
import { WorkerMessageService } from './message-service';

describe('Worker pub/sub', () => {
  let worker: Worker;

  beforeEach(() => {
    // Speaks the wire format: answers each 'ping' event with a 'pong' event of its own, and echoes the event back
    // unchanged, as a transport that returns an object's own event would
    const workerCode = `
      self.onmessage = ({ data }) => {
        if (data.topic === 'ping') {
          self.postMessage({ topic: 'pong', body: 'pong:' + data.body, publisher: 'worker' });
          self.postMessage(data);
        }
      };
    `;

    worker = new Worker(URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' })));
  });

  afterEach(() => {
    worker.terminate();
  });

  function record<T>(values$: Observable<T>): T[] {
    const values: T[] = [];

    values$.subscribe(value => values.push(value));

    return values;
  }

  class Pinger extends WorkerMessageService {
    @Publish('ping')
    ping(_value: string): void {}

    @Subscribe('pong')
    pongs(): Observable<string> {
      return null!;
    }

    @Subscribe('ping')
    pings(): Observable<string> {
      return null!;
    }
  }

  it('publishes to the worker and receives its events, but not its own events echoed back', async () => {
    const pinger = new Pinger(worker);
    const pongs = record(pinger.pongs());
    const pings = record(pinger.pings());

    pinger.ping('a');

    await vi.waitFor(() => expect(pongs).toEqual(['pong:a']));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(pings).toEqual([]);
  });

  it('publishes and subscribes from a client and from a host', async () => {
    class Client extends WorkerMessageClient {
      @Publish('ping')
      ping(_value: string): void {}

      @Subscribe('pong')
      pongs(): Observable<string> {
        return null!;
      }
    }

    class Host extends WorkerMessageHost {
      @Publish('ping')
      ping(_value: string): void {}

      @Subscribe('pong')
      pongs(): Observable<string> {
        return null!;
      }
    }

    const client = new Client(worker);
    const host = new Host(worker);
    const atClient = record(client.pongs());
    const atHost = record(host.pongs());

    client.ping('from client');
    host.ping('from host');

    await vi.waitFor(() => {
      expect(atClient).toEqual(['pong:from client', 'pong:from host']);
      expect(atHost).toEqual(['pong:from client', 'pong:from host']);
    });

    host.terminate();
  });

  it('waits for a worker given as a promise', async () => {
    class Client extends WorkerMessageClient {
      @Publish('ping')
      ping(_value: string): void {}

      @Subscribe('pong')
      pongs(): Observable<string> {
        return null!;
      }
    }

    const client = new Client(new Promise<Worker>(resolve => setTimeout(() => resolve(worker), 20)));
    const pongs = record(client.pongs());

    client.ping('late');

    await vi.waitFor(() => expect(pongs).toEqual(['pong:late']));
  });
});
