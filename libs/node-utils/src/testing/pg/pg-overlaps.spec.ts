import { PgOverlaps } from './pg-overlaps';

/**
 * A client whose queries end when a test says so
 */
class FakeClient {
  readonly ends: { resolve: () => void; reject: (error: Error) => void }[] = [];

  query(_query: unknown, callback?: () => void): Promise<void> | undefined {
    return callback ? undefined : new Promise((resolve, reject) => this.ends.push({ resolve, reject }));
  }
}

describe('PgOverlaps', () => {
  const original = FakeClient.prototype.query;
  let overlaps: PgOverlaps;
  let client: FakeClient;

  beforeEach(() => {
    overlaps = PgOverlaps.watch(FakeClient);
    client = new FakeClient();
  });

  afterEach(() => overlaps.stop());

  it('should accept queries that wait for one another', async () => {
    const first = client.query('SELECT 1');
    client.ends[0].resolve();
    await first;

    const second = client.query('SELECT 2');
    client.ends[1].reject(new Error('failed'));
    await expect(second).rejects.toThrow('failed');
    void client.query('ROLLBACK');

    expect(() => overlaps.expectNone()).not.toThrow();
  });

  it('should accept queries of different connections at the same time', () => {
    void client.query('SELECT 1');
    void new FakeClient().query('SELECT 2');

    expect(() => overlaps.expectNone()).not.toThrow();
  });

  it('should fail for a query beside another one, with its text and the place that sent it', () => {
    void client.query('SELECT 1');
    void client.query({ text: 'SELECT 2\n  FROM items', values: ['secret'] });

    expect(() => overlaps.expectNone()).toThrow(/^Queries were sent on a connection that was still running another one.*\n- SELECT 2 FROM items\n {2}at .*pg-overlaps\.spec\.ts:\d+/);
  });

  it('should start over after it failed', () => {
    void client.query('SELECT 1');
    void client.query('SELECT 2');

    expect(() => overlaps.expectNone()).toThrow(AggregateError);
    expect(() => overlaps.expectNone()).not.toThrow();
  });

  it('should leave the answer and queries with a callback alone', async () => {
    const answer = client.query('SELECT 1');
    client.ends[0].resolve();
    await expect(answer).resolves.toBeUndefined();

    client.query('SELECT 2', () => undefined);
    client.query('SELECT 3', () => undefined);

    expect(() => overlaps.expectNone()).not.toThrow();
  });

  it('should keep the depth of stack traces', () => {
    const { stackTraceLimit } = Error;
    void client.query('SELECT 1');
    void client.query('SELECT 2');

    expect(Error.stackTraceLimit).toBe(stackTraceLimit);
  });

  it('should put the class back as it was', () => {
    overlaps.stop();

    expect(FakeClient.prototype.query).toBe(original);
  });
});
