import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { firstValueFrom, of, toArray } from 'rxjs';

import { PgOutboxWatermark } from './pg-outbox-watermark';
import type { PgQueryable } from './pg-queryable';

describe('PgOutboxWatermark', () => {
  const looks = (...each: PgOutboxWatermark.Look[]): PgOutboxWatermark.State => each.reduce(PgOutboxWatermark.settle, PgOutboxWatermark.START);

  describe('settle', () => {
    it('should mark new rows and settle them once no older transaction runs', () => {
      // Rows up to 5 are committed; the mark (transaction 101) is taken after the snapshot, so it waits one look
      const marked = looks({ seq: 5, xmin: 101n, mark: [101n] });

      expect(marked).toEqual({ safe: 0, marks: [{ seq: 5, xid: 101n }] });
      expect(PgOutboxWatermark.marked(marked)).toBe(5);

      // Nothing older than 101 runs any more: everything up to 5 is settled
      expect(PgOutboxWatermark.settle(marked, { seq: 5, xmin: 102n, mark: [] })).toEqual({ safe: 5, marks: [] });
    });

    it('should wait while a transaction older than the mark still runs: it may hold a lower value', () => {
      // Transaction 90 took 4 and has not committed; 5 is committed and visible
      const waiting = looks({ seq: 5, xmin: 90n, mark: [101n] }, { seq: 5, xmin: 90n, mark: [] }, { seq: 5, xmin: 90n, mark: [] });

      expect(waiting.safe).toBe(0);
      expect(PgOutboxWatermark.settle(waiting, { seq: 5, xmin: 102n, mark: [] }).safe).toBe(5);
    });

    it('should keep later marks waiting behind a long transaction and settle each in its turn', () => {
      const state = looks({ seq: 5, xmin: 90n, mark: [101n] }, { seq: 9, xmin: 90n, mark: [110n] }, { seq: 9, xmin: 105n, mark: [] });

      // 90 has ended, 105 still runs: the first mark is settled, the second (110) is not
      expect(state).toEqual({ safe: 5, marks: [{ seq: 9, xid: 110n }] });
      expect(PgOutboxWatermark.settle(state, { seq: 12, xmin: 120n, mark: [120n] })).toEqual({ safe: 9, marks: [{ seq: 12, xid: 120n }] });
    });

    it('should never move back, and need no mark while there is nothing new', () => {
      const settled = looks({ seq: 5, xmin: 101n, mark: [101n] }, { seq: 5, xmin: 102n, mark: [] });

      expect(PgOutboxWatermark.marked(settled)).toBe(5);
      expect(PgOutboxWatermark.settle(settled, { seq: 5, xmin: 300n, mark: [] })).toEqual(settled);
    });
  });

  describe('statement', () => {
    it('should quote the table and the column, and pass the marked value as a parameter', () => {
      const { text, values } = PgOutboxWatermark.statement({ table: ['app', 'out"box'], column: 'position' }, 7);

      expect(text).toContain('max("position")');
      expect(text).toContain('FROM "app"."out""box"');
      expect(values).toEqual([7]);
    });

    it('should read the column seq by default', () => {
      expect(PgOutboxWatermark.statement({ table: 'outbox' }, 0).text).toContain('max("seq")');
    });
  });

  describe('watch', () => {
    /** A database that answers each look with the next row, in the shape of the driver named */
    const database = (shape: 'pg' | 'typeorm', ...rows: { seq: string; xmin: string; mark: string | null }[]) => {
      const queries: unknown[][] = [];
      const answers = [...rows];
      const query = (_text: string, values: unknown[]) => {
        queries.push(values);

        const row = answers.shift();

        return Promise.resolve(shape === 'pg' ? { rows: [row] } : [row]);
      };

      return { queries, query } satisfies PgQueryable & { queries: unknown[][] };
    };

    it.each(['pg', 'typeorm'] as const)('should look once per tick and emit the settled value (%s rows)', async shape => {
      const db = database(shape, { seq: '5', xmin: '101', mark: '101' }, { seq: '5', xmin: '102', mark: null }, { seq: '8', xmin: '103', mark: '103' });
      const watermark = new PgOutboxWatermark(db, { table: 'outbox' });

      await expect(firstValueFrom(watermark.watch(of(1, 2, 3)).pipe(toArray()))).resolves.toEqual([0, 5, 5]);
      // Each look is told how far the outbox is marked: nothing, then 5 (waiting), then 5 (settled)
      expect(db.queries).toEqual([[0], [5], [5]]);
    });

    it('should start again from nothing with each subscription', async () => {
      const db = database('pg', { seq: '5', xmin: '101', mark: '101' }, { seq: '5', xmin: '102', mark: '102' });
      const watermark = new PgOutboxWatermark(db, { table: 'outbox' });

      await firstValueFrom(watermark.watch(of(1)).pipe(toArray()));
      await firstValueFrom(watermark.watch(of(1)).pipe(toArray()));

      expect(db.queries).toEqual([[0], [0]]);
    });

    it('should error when a look fails', async () => {
      const watermark = new PgOutboxWatermark({ query: () => Promise.reject(new Error('away')) }, { table: 'outbox' });

      await expect(firstValueFrom(watermark.watch(of(1)))).rejects.toThrow('away');
    });
  });

  describe('against Postgres', () => {
    let db: ChildProcess;
    /** A real Postgres (PGlite) in a child process, one query at a time; it answers like `pg`, with `{ rows }` */
    const postgres: PgQueryable = {
      query: async (text, values) => {
        const answer = once(db, 'message') as Promise<[{ rows?: unknown[]; error?: string }]>;

        db.send({ text, values });

        const [{ rows, error }] = await answer;

        return rows ? { rows } : Promise.reject(new Error(`${error}\n${text}`));
      },
    };

    beforeAll(async () => {
      db = fork(join(__dirname, 'pg-predicates.pglite.cjs'));
      await once(db, 'message');
      await postgres.query('CREATE TABLE "Out box" ("position" bigserial PRIMARY KEY, "body" text)', []);
    }, 30_000);

    afterAll(() => {
      db.disconnect();
    });

    it('should settle rows on the look after the one that marked them, and use no transaction id while idle', async () => {
      const watermark = new PgOutboxWatermark(postgres, { table: 'Out box', column: 'position' });
      const empty = await watermark.look(0);

      expect(empty).toEqual({ seq: 0, xmin: expect.any(BigInt), mark: [] });

      await postgres.query(`INSERT INTO "Out box" ("body") VALUES ('a'), ('b'), ('c')`, []);

      const marked = await watermark.look(0);
      const idle = await watermark.look(3);
      const again = await watermark.look(3);

      expect(marked).toEqual({ seq: 3, xmin: expect.any(BigInt), mark: [expect.any(BigInt)] });
      expect(marked.mark[0]).toBeGreaterThanOrEqual(marked.xmin);
      expect(idle).toEqual({ seq: 3, xmin: (marked.mark[0] ?? 0n) + 1n, mark: [] });
      // No transaction id was used by the idle look
      expect(again.xmin).toBe(idle.xmin);
      expect([empty, marked, idle].reduce(PgOutboxWatermark.settle, PgOutboxWatermark.START)).toEqual({ safe: 3, marks: [] });

      await expect(firstValueFrom(watermark.watch(of(1, 2)).pipe(toArray()))).resolves.toEqual([0, 3]);
    });
  });
});
