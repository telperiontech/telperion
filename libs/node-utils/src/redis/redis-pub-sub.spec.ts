import { EventEmitter } from 'node:events';

import { Redis } from 'ioredis';
import type { Observable } from 'rxjs';

import { RedisConnectionClosedError } from './connection-closed-error';
import { RedisPubSub } from './redis-pub-sub';

jest.mock('ioredis', () => ({ __esModule: true, Redis: jest.fn() }));

/**
 * Just enough of an ioredis client: records commands, and emits what a test tells it to
 */
class FakeRedis extends EventEmitter {
  readonly commands: string[] = [];
  readonly subscribe = jest.fn((channel: string) => this.#run(`SUBSCRIBE ${channel}`, 1));
  readonly unsubscribe = jest.fn((channel: string) => this.#run(`UNSUBSCRIBE ${channel}`, 0));
  readonly publish = jest.fn((channel: string, message: string) => this.#run(`PUBLISH ${channel} ${message}`, 2));
  readonly disconnect = jest.fn();
  readonly quit = jest.fn(() => Promise.resolve('OK'));

  constructor(readonly failing: RegExp = /^$/) {
    super();
  }

  message(channel: string, message: string): void {
    this.emit('message', channel, message);
  }

  close(error?: Error): void {
    if (error) this.emit('error', error);
    this.emit('close');
  }

  asRedis(): Redis {
    return this as unknown as Redis;
  }

  #run<T>(command: string, result: T): Promise<T> {
    this.commands.push(command);

    return this.failing.test(command) ? Promise.reject(new Error(`failed: ${command}`)) : Promise.resolve(result);
  }
}

/** Lets pending promises and their callbacks run */
function flush(): Promise<void> {
  return new Promise(resolve => setImmediate(resolve));
}

/** Subscribes and collects the values and the error */
function record<T>(stream: Observable<T>) {
  const values: T[] = [];
  const errors: unknown[] = [];
  const subscription = stream.subscribe({ next: value => values.push(value), error: (error: unknown) => errors.push(error) });

  return { values, errors, subscription };
}

describe('RedisPubSub', () => {
  let client: FakeRedis;
  let connect: jest.Mock<Redis, []>;
  let pubSub: RedisPubSub;

  beforeEach(() => {
    client = new FakeRedis();
    connect = jest.fn(() => client.asRedis());
    pubSub = new RedisPubSub(connect);
  });

  it('does not connect before the first subscriber', async () => {
    pubSub.listen('events');
    await flush();

    expect(connect).not.toHaveBeenCalled();
  });

  it('emits null once SUBSCRIBE is in place, then the messages of the channel only', async () => {
    const events = record(pubSub.listen('events'));

    expect(events.values).toEqual([]);

    await flush();
    client.message('events', 'a');
    client.message('other', 'b');

    expect(client.commands).toEqual(['SUBSCRIBE events']);
    expect(events.values).toEqual([null, 'a']);
  });

  it('holds back a message that arrives before the SUBSCRIBE reply is handled', async () => {
    const reply = Promise.withResolvers<number>();

    client.subscribe.mockReturnValueOnce(reply.promise);

    const events = record(pubSub.listen('events'));

    await flush();
    reply.resolve(1);
    client.message('events', 'early'); // same tick as the reply, before its callbacks
    await flush();

    expect(events.values).toEqual([null, 'early']);
  });

  it('shares one connection between channels, and one SUBSCRIBE between subscribers of a channel', async () => {
    const first = record(pubSub.listen('events'));
    const second = record(pubSub.listen('events'));
    const other = record(pubSub.listen('other'));

    await flush();
    client.message('events', '1');

    expect(connect).toHaveBeenCalledTimes(1);
    expect(client.commands).toEqual(['SUBSCRIBE events', 'SUBSCRIBE other']);
    expect(first.values).toEqual([null, '1']);
    expect(second.values).toEqual([null, '1']);
    expect(other.values).toEqual([null]);
  });

  it("unsubscribes after a channel's last subscriber, and disconnects after the last one", async () => {
    const first = record(pubSub.listen('events'));
    const other = record(pubSub.listen('other'));

    await flush();
    first.subscription.unsubscribe();

    expect(client.commands).toContain('UNSUBSCRIBE events');
    expect(client.disconnect).not.toHaveBeenCalled();

    other.subscription.unsubscribe();
    await flush();

    expect(client.commands).toContain('UNSUBSCRIBE other');
    expect(client.disconnect).toHaveBeenCalledTimes(1);
  });

  it('replays the last value to late subscribers', async () => {
    record(pubSub.listen('events'));
    await flush();

    expect(record(pubSub.listen('events')).values).toEqual([null]);

    client.message('events', '42');

    expect(record(pubSub.listen('events')).values).toEqual(['42']);
    expect(client.commands).toEqual(['SUBSCRIBE events']);
  });

  it('errors every stream when the connection closes, with the last error as cause, and reconnects for the next subscriber', async () => {
    const events = record(pubSub.listen('events'));
    const other = record(pubSub.listen('other'));
    const cause = new Error('ECONNRESET');

    await flush();
    client.close(cause);

    expect(events.errors).toEqual([expect.any(RedisConnectionClosedError)]);
    expect((events.errors[0] as Error).cause).toBe(cause);
    expect(other.errors).toHaveLength(1);

    await flush();

    expect(client.disconnect).toHaveBeenCalledTimes(1);

    const next = new FakeRedis();

    connect.mockReturnValueOnce(next.asRedis());

    const again = record(pubSub.listen('events'));

    await flush();

    expect(next.commands).toEqual(['SUBSCRIBE events']);
    expect(again.values).toEqual([null]);
  });

  it('does not error on an error event alone, only once the connection closes', async () => {
    const events = record(pubSub.listen('events'));

    await flush();
    client.emit('error', new Error('timeout'));

    expect(events.errors).toEqual([]);

    client.emit('end');

    expect(events.errors).toEqual([expect.any(RedisConnectionClosedError)]);
    expect(RedisPubSub.ConnectionClosedError).toBe(RedisConnectionClosedError);
  });

  it('errors without a cause when the connection closes without an error', async () => {
    const events = record(pubSub.listen('events'));

    await flush();
    client.close();

    expect((events.errors[0] as Error).cause).toBeUndefined();
  });

  it('errors only the channel whose SUBSCRIBE fails', async () => {
    client = new FakeRedis(/^SUBSCRIBE broken$/);
    connect.mockReturnValue(client.asRedis());

    const broken = record(pubSub.listen('broken'));
    const events = record(pubSub.listen('events'));

    await flush();
    client.message('events', '1');

    expect(broken.errors).toEqual([new Error('failed: SUBSCRIBE broken')]);
    expect(events.values).toEqual([null, '1']);
  });

  it('errors every stream when connecting fails', async () => {
    const error = new Error('refused');

    connect.mockImplementationOnce(() => Promise.reject(error) as unknown as Redis);

    const events = record(pubSub.listen('events'));

    await flush();

    expect(events.errors).toEqual([error]);
  });

  describe('publish', () => {
    it('publishes over one separate connection, opened on the first call', async () => {
      const publisher = new FakeRedis();

      record(pubSub.listen('events'));
      await flush();
      connect.mockReturnValue(publisher.asRedis());

      await expect(pubSub.publish('events', 'a')).resolves.toBe(2);
      await pubSub.publish('events', 'b');

      expect(connect).toHaveBeenCalledTimes(2);
      expect(publisher.commands).toEqual(['PUBLISH events a', 'PUBLISH events b']);
      expect(client.commands).toEqual(['SUBSCRIBE events']);
    });

    it('closes the publisher connection, and opens a new one for a later publish', async () => {
      await pubSub.publish('events', 'a');
      await pubSub.close();

      expect(client.quit).toHaveBeenCalledTimes(1);

      await pubSub.publish('events', 'b');

      expect(connect).toHaveBeenCalledTimes(2);
    });

    it('closes without a publisher connection', async () => {
      await expect(pubSub.close()).resolves.toBeUndefined();
      expect(connect).not.toHaveBeenCalled();
    });
  });

  describe('connector', () => {
    it('opens an ioredis client with the URL and options', () => {
      const RedisMock = Redis as unknown as jest.Mock;

      RedisMock.mockImplementation(() => client);

      expect(RedisPubSub.connector('redis://localhost:6379', { password: 'pw' })()).toBe(client);
      expect(RedisMock).toHaveBeenCalledWith('redis://localhost:6379', { password: 'pw' });
    });
  });
});
