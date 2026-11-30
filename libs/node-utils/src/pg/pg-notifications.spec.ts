import { EventEmitter } from 'node:events';

import pg from 'pg';
import type { Observable } from 'rxjs';

import { ConnectionEndedError } from './connection-ended-error';
import { PgNotifications } from './pg-notifications';

jest.mock('pg', () => ({ __esModule: true, default: { Client: jest.fn() } }));

/**
 * Just enough of a `pg.Client`: records queries, and emits what a test tells it to
 */
class FakeClient extends EventEmitter {
  readonly query = jest.fn((sql: string) => (this.failing.test(sql) ? Promise.reject(new Error(`failed: ${sql}`)) : Promise.resolve({})));
  readonly end = jest.fn(() => Promise.resolve());
  readonly connect = jest.fn(() => Promise.resolve());

  constructor(readonly failing: RegExp = /^$/) {
    super();
  }

  get queries(): string[] {
    return this.query.mock.calls.map(([sql]) => sql);
  }

  notify(channel: string, payload?: string): void {
    this.emit('notification', { processId: 1, channel, payload });
  }

  asClient(): pg.Client {
    return this as unknown as pg.Client;
  }
}

/**
 * Lets pending promises and their callbacks run
 */
function flush(): Promise<void> {
  return new Promise(resolve => setImmediate(resolve));
}

/**
 * Subscribes and collects the values and the error
 */
function record<T>(stream: Observable<T>) {
  const values: T[] = [];
  const errors: unknown[] = [];
  const subscription = stream.subscribe({ next: value => values.push(value), error: (error: unknown) => errors.push(error) });

  return { values, errors, subscription };
}

describe('PgNotifications', () => {
  let client: FakeClient;
  let connect: jest.Mock<Promise<pg.Client>, []>;
  let notifications: PgNotifications;

  beforeEach(() => {
    client = new FakeClient();
    connect = jest.fn(() => Promise.resolve(client.asClient()));
    notifications = new PgNotifications(connect);
  });

  it('should not connect before the first subscriber', async () => {
    notifications.listen('orders');
    await flush();

    expect(connect).not.toHaveBeenCalled();
  });

  it('should emit null once LISTEN is in place', async () => {
    const orders = record(notifications.listen('orders'));

    expect(orders.values).toEqual([]);

    await flush();

    expect(client.queries).toEqual(['LISTEN "orders"']);
    expect(orders.values).toEqual([null]);
  });

  it("should emit the payloads of the channel's notifications only", async () => {
    const orders = record(notifications.listen('orders'));

    await flush();
    client.notify('orders', '42');
    client.notify('invoices', '7');
    client.notify('Orders', '8');
    client.notify('orders');

    expect(orders.values).toEqual([null, '42', '']);
  });

  it('should share one connection between channels, and one LISTEN between subscribers of a channel', async () => {
    const first = record(notifications.listen('orders'));
    const second = record(notifications.listen('orders'));
    const invoices = record(notifications.listen('invoices'));

    await flush();
    client.notify('orders', '1');

    expect(connect).toHaveBeenCalledTimes(1);
    expect(client.queries).toEqual(['LISTEN "orders"', 'LISTEN "invoices"']);
    expect(first.values).toEqual([null, '1']);
    expect(second.values).toEqual([null, '1']);
    expect(invoices.values).toEqual([null]);
  });

  it("should UNLISTEN after a channel's last subscriber, and close the connection after the last one", async () => {
    const first = record(notifications.listen('orders'));
    const second = record(notifications.listen('orders'));
    const invoices = record(notifications.listen('invoices'));

    await flush();
    first.subscription.unsubscribe();

    expect(client.queries).not.toContain('UNLISTEN "orders"');

    second.subscription.unsubscribe();

    expect(client.queries).toContain('UNLISTEN "orders"');
    expect(client.end).not.toHaveBeenCalled();

    invoices.subscription.unsubscribe();
    await flush();

    expect(client.queries).toContain('UNLISTEN "invoices"');
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  it('should listen again after a channel had no subscribers', async () => {
    record(notifications.listen('orders')).subscription.unsubscribe();
    await flush();

    const again = record(notifications.listen('orders'));

    await flush();

    expect(connect).toHaveBeenCalledTimes(2);
    expect(again.values).toEqual([null]);
  });

  it('should replay the last value to late subscribers', async () => {
    record(notifications.listen('orders'));
    await flush();

    expect(record(notifications.listen('orders')).values).toEqual([null]);

    client.notify('orders', '42');

    expect(record(notifications.listen('orders')).values).toEqual(['42']);
    expect(client.queries).toEqual(['LISTEN "orders"']);
  });

  it('should share a kept stream with later listen calls', async () => {
    const kept = notifications.listen('orders');

    record(kept).subscription.unsubscribe();
    await flush();

    const fromKept = record(kept);
    const fromListen = record(notifications.listen('orders'));

    await flush();
    client.notify('orders', '1');

    expect(client.queries).toEqual(['LISTEN "orders"']);
    expect(fromKept.values).toEqual([null, '1']);
    expect(fromListen.values).toEqual([null, '1']);
  });

  it('should error every subscriber on a connection error, and reconnect for the next one', async () => {
    const orders = record(notifications.listen('orders'));
    const invoices = record(notifications.listen('invoices'));
    const error = new Error('connection reset');

    await flush();
    client.emit('error', error);

    expect(orders.errors).toEqual([error]);
    expect(invoices.errors).toEqual([error]);

    await flush();

    expect(client.end).toHaveBeenCalledTimes(1);

    const next = new FakeClient();

    connect.mockResolvedValueOnce(next.asClient());

    const again = record(notifications.listen('orders'));

    await flush();

    expect(connect).toHaveBeenCalledTimes(2);
    expect(next.queries).toEqual(['LISTEN "orders"']);
    expect(again.values).toEqual([null]);
  });

  it('should error every subscriber when the connection ends', async () => {
    const orders = record(notifications.listen('orders'));

    await flush();
    client.emit('end');

    expect(orders.errors).toEqual([expect.any(ConnectionEndedError)]);
    expect(PgNotifications.ConnectionEndedError).toBe(ConnectionEndedError);
  });

  it('should error every subscriber when connecting fails', async () => {
    const error = new Error('no route to host');

    connect.mockRejectedValueOnce(error);

    const orders = record(notifications.listen('orders'));

    await flush();

    expect(orders.errors).toEqual([error]);
  });

  it('should close a connection that opens after the last subscriber left', async () => {
    record(notifications.listen('orders')).subscription.unsubscribe();
    await flush();

    expect(client.queries).toEqual([]);
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  it('should error only the channel whose LISTEN fails', async () => {
    client = new FakeClient(/^LISTEN "broken"$/);
    connect.mockResolvedValue(client.asClient());

    const broken = record(notifications.listen('broken'));
    const orders = record(notifications.listen('orders'));

    await flush();
    client.notify('orders', '1');

    expect(broken.errors).toEqual([new Error('failed: LISTEN "broken"')]);
    expect(orders.values).toEqual([null, '1']);
    expect(orders.errors).toEqual([]);
  });

  it('should quote channel names', async () => {
    const quoted = record(notifications.listen('say "hi"; DROP TABLE x'));

    await flush();
    client.notify('say "hi"; DROP TABLE x', 'hello');

    expect(client.queries).toEqual(['LISTEN "say ""hi""; DROP TABLE x"']);
    expect(quoted.values).toEqual([null, 'hello']);
  });

  describe('connector', () => {
    it('should open a client with the connection string and options, and connect it', async () => {
      const Client = pg.Client as unknown as jest.Mock;

      Client.mockImplementation(() => client);

      const opened = await PgNotifications.connector('postgres://localhost/app', { ssl: false })();

      expect(Client).toHaveBeenCalledWith({ ssl: false, connectionString: 'postgres://localhost/app' });
      expect(client.connect).toHaveBeenCalled();
      expect(opened).toBe(client);
    });

    it('should reject when connecting fails', async () => {
      const failing = new FakeClient();

      failing.connect.mockRejectedValueOnce(new Error('refused'));
      (pg.Client as unknown as jest.Mock).mockImplementation(() => failing);

      await expect(PgNotifications.connector('postgres://localhost/app')()).rejects.toThrow('refused');
    });
  });
});
