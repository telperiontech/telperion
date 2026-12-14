import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { firstValueFrom, map, type Observable, of, take, toArray } from 'rxjs';

import type { PgQueryable } from './pg-queryable';
import { PgRelay } from './pg-relay';

type Row = Record<string, unknown>;

describe('PgRelay', () => {
  let db: ChildProcess;
  let batches: number[][];
  /** A real Postgres (PGlite) in a child process; it answers like `pg`, with `{ rows }` */
  const send = async <T = Row>(text: string, values: unknown[] = []): Promise<{ rows: T[] }> => {
    const answer = once(db, 'message') as Promise<[{ rows?: T[]; error?: string }]>;

    db.send({ text, values });

    const [{ rows, error }] = await answer;

    return rows ? { rows } : Promise.reject(new Error(`${error}\n${text}`));
  };
  /** It has one connection: whoever uses it waits for the one before, as connections of a pool would be handed out */
  let busy: Promise<unknown> = Promise.resolve();
  const alone = <T>(work: () => Promise<T>): Promise<T> => {
    const done = busy.then(work);

    busy = done.catch(() => undefined);

    return done;
  };
  const query = <T = Row>(text: string, values: unknown[] = []) => alone(() => send<T>(text, values));
  /** The connection as a database: a transaction is `BEGIN` … `COMMIT`, or `ROLLBACK` when the work fails */
  const postgres: PgRelay.Database<PgQueryable> = {
    query,
    transaction: work =>
      alone(() =>
        send('BEGIN')
          .then(() => work({ query: send }))
          .then(
            result => send('COMMIT').then(() => result),
            (error: unknown) => send('ROLLBACK').then(() => Promise.reject(error)),
          ),
      ),
  };
  const consumer = (name: string, consume: PgRelay.Consumer<PgQueryable, Row>['consume'] = () => Promise.resolve()): PgRelay.Consumer<PgQueryable, Row> => ({
    name,
    consume: (session, events) => {
      batches.push(events.map(event => Number(event['seq'])));

      return consume(session, events);
    },
  });
  /** A watermark that calls everything up to `safe` settled on every tick */
  const settled = (safe: number): PgRelay.Watermark => ({ watch: (ticks: Observable<unknown>) => ticks.pipe(map(() => safe)) });
  const relay = (consumers: PgRelay.Consumer<PgQueryable, Row>[], safe = 0, options: Partial<PgRelay.Options<PgQueryable, Row>> = {}) =>
    new PgRelay(postgres, { source: PgRelay.rows('outbox'), watermark: settled(safe), consumers, ...options });
  const record = (count: number) => query(`INSERT INTO "outbox" ("body") SELECT 'row' FROM generate_series(1, $1::int)`, [count]);
  const cursor = async (name: string, table = 'relay_cursor') => Number((await query<{ seq: string }>(`SELECT "seq" FROM "${table}" WHERE "consumer" = $1`, [name])).rows[0]?.seq);
  const place = (name: string, seq: number) =>
    query(`INSERT INTO "relay_cursor" ("consumer", "seq") VALUES ($1, $2) ON CONFLICT ("consumer") DO UPDATE SET "seq" = excluded."seq"`, [name, seq]);

  beforeAll(async () => {
    db = fork(join(__dirname, 'pg-predicates.pglite.cjs'));
    await once(db, 'message');
    await query('CREATE TABLE "outbox" ("seq" bigserial PRIMARY KEY, "body" text NOT NULL)');
    // The cursor table as the documentation gives it
    await query('CREATE TABLE "relay_cursor" ("consumer" text PRIMARY KEY, "seq" bigint NOT NULL, "updated_at" timestamptz NOT NULL DEFAULT now())');
    await query('CREATE TABLE "handled" ("seq" bigint PRIMARY KEY)');
  }, 30_000);

  afterAll(() => {
    db.disconnect();
  });

  beforeEach(async () => {
    batches = [];
    await query('TRUNCATE "outbox", "relay_cursor", "handled" RESTART IDENTITY');
    await place('mailer', 0);
  });

  describe('advance', () => {
    it('should hand a consumer the rows after its cursor in order, up to the watermark, and move the cursor', async () => {
      await record(5);

      const mailer = consumer('mailer');

      await expect(relay([mailer]).advance(mailer, 3)).resolves.toBe(3);
      expect(batches).toEqual([[1, 2, 3]]);
      await expect(cursor('mailer')).resolves.toBe(3);

      await expect(relay([mailer]).advance(mailer, 5)).resolves.toBe(2);
      await expect(relay([mailer]).advance(mailer, 5)).resolves.toBe(0);
      expect(batches).toEqual([[1, 2, 3], [4, 5], []]);
      await expect(cursor('mailer')).resolves.toBe(5);
    });

    it('should commit what the consumer writes together with the cursor', async () => {
      await record(2);

      const mailer = consumer('mailer', (session, events) => session.query('INSERT INTO "handled" ("seq") SELECT unnest($1::bigint[])', [events.map(event => event['seq'])]));

      await relay([mailer]).advance(mailer, 2);

      expect((await query('SELECT "seq" FROM "handled" ORDER BY "seq"')).rows).toEqual([{ seq: 1 }, { seq: 2 }]);
    });

    it('should leave the cursor, and write nothing, when the consumer fails: the rows are handed over again', async () => {
      await record(2);

      const failing = consumer('mailer', session => session.query('INSERT INTO "handled" ("seq") VALUES (1)', []).then(() => Promise.reject(new Error('no'))));

      await expect(relay([failing]).advance(failing, 2)).rejects.toThrow('no');
      await expect(cursor('mailer')).resolves.toBe(0);
      expect((await query('SELECT * FROM "handled"')).rows).toEqual([]);

      await expect(relay([consumer('mailer')]).advance(consumer('mailer'), 2)).resolves.toBe(2);
    });

    it('should hand over nothing to a consumer without a cursor row', async () => {
      await record(2);

      await expect(relay([]).advance(consumer('unknown'), 2)).resolves.toBe(0);
      expect(batches).toEqual([]);
    });

    it('should hand over at most a batch', async () => {
      await record(5);

      const mailer = consumer('mailer');

      await expect(relay([mailer], 0, { batch: 2 }).advance(mailer, 5)).resolves.toBe(2);
      await expect(cursor('mailer')).resolves.toBe(2);
    });

    it('should read what the source reads, and keep cursors in the table it is given', async () => {
      await query('CREATE TABLE IF NOT EXISTS "Places" ("consumer" text PRIMARY KEY, "seq" bigint NOT NULL, "updated_at" timestamptz NOT NULL DEFAULT now())');
      await query(`INSERT INTO "Places" ("consumer", "seq") VALUES ('mailer', 1) ON CONFLICT ("consumer") DO UPDATE SET "seq" = 1`);

      const seen: number[][] = [];
      const numbers = new PgRelay<PgQueryable, number>(postgres, {
        source: { read: (_session, { after, upTo, limit }) => Promise.resolve([after + 1, upTo, limit]), seq: event => event },
        watermark: settled(0),
        consumers: [],
        cursors: 'Places',
      });

      await numbers.advance({ name: 'mailer', consume: (_session, events) => Promise.resolve(seen.push([...events])) }, 40);

      expect(seen).toEqual([[2, 40, PgRelay.BATCH]]);
      await expect(cursor('mailer', 'Places')).resolves.toBe(PgRelay.BATCH);
      await expect(cursor('mailer')).resolves.toBe(0);
    });
  });

  describe('run', () => {
    it('should feed a consumer batch after batch until it is at the watermark, each consumer from its own cursor', async () => {
      await record(PgRelay.BATCH + 5);
      await place('later', PgRelay.BATCH + 3);

      const counts = await firstValueFrom(relay([consumer('mailer'), consumer('later')], PgRelay.BATCH + 5).run(of(null)).pipe(toArray()));

      expect(counts.sort((a, b) => a - b)).toEqual([2, 5, PgRelay.BATCH]);
      await expect(cursor('mailer')).resolves.toBe(PgRelay.BATCH + 5);
      await expect(cursor('later')).resolves.toBe(PgRelay.BATCH + 5);
    });

    it('should look once more after a full batch that ends at the watermark', async () => {
      await record(4);

      await expect(firstValueFrom(relay([consumer('mailer')], 4, { batch: 2 }).run(of(null)).pipe(toArray()))).resolves.toEqual([2, 2, 0]);
      expect(batches).toEqual([[1, 2], [3, 4], []]);
    });

    it('should do nothing for a consumer that is at the watermark, or has no cursor row', async () => {
      await record(2);
      await place('mailer', 2);

      await expect(firstValueFrom(relay([consumer('mailer'), consumer('unknown')], 2).run(of(null)).pipe(toArray()))).resolves.toEqual([]);
      expect(batches).toEqual([]);
    });

    it('should report a failure and start again after the pause, without erroring', async () => {
      await record(2);

      const failures: unknown[] = [];
      let attempts = 0;
      const flaky = consumer('mailer', () => (++attempts === 1 ? Promise.reject(new Error('no')) : Promise.resolve()));
      const counts = await firstValueFrom(
        relay([flaky], 2, { restart: 10, failed: error => failures.push(error) })
          .run(of(null))
          .pipe(take(1), toArray()),
      );

      expect(counts).toEqual([2]);
      expect(failures).toEqual([new Error('no')]);
      expect(batches).toEqual([[1, 2], [1, 2]]);
    });
  });

  describe('rows', () => {
    it('should quote the table and the column, and read the column as the sequence value', async () => {
      const queries: [string, unknown[]][] = [];
      const source = PgRelay.rows(['app', 'Out box'], 'position');
      const rows = await source.read({ query: (text, values) => Promise.resolve(queries.push([text, values])).then(() => [{ position: '7' }]) }, { after: 1, upTo: 9, limit: 3 });

      expect(queries).toEqual([['SELECT * FROM "app"."Out box" WHERE "position" > $1 AND "position" <= $2 ORDER BY "position" LIMIT $3', [1, 9, 3]]]);
      expect(rows.map(row => source.seq(row))).toEqual([7]);
    });
  });
});
