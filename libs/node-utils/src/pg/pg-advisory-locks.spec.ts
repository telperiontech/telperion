import { firstValueFrom, lastValueFrom, of, throwError } from 'rxjs';
import type { DataSource, EntityManager } from 'typeorm';

import { PgAdvisoryLocks } from './pg-advisory-locks';

/**
 * Just enough of a database: records each transaction's isolation level and queries, and whether it committed
 */
class FakeDatabase {
  readonly transactions: { isolationLevel: string; queries: [string, unknown[]][]; committed?: boolean }[] = [];

  transaction<T>(isolationLevel: string, work: (session: PgAdvisoryLocks.Session) => Promise<T>): Promise<T> {
    const transaction: (typeof this.transactions)[number] = { isolationLevel, queries: [] };

    this.transactions.push(transaction);

    return work({ query: (text, values) => Promise.resolve(transaction.queries.push([text, values])) }).then(
      result => ((transaction.committed = true), result),
      (error: unknown) => ((transaction.committed = false), Promise.reject(error)),
    );
  }
}

describe('PgAdvisoryLocks', () => {
  describe('statement', () => {
    it('should lock the distinct keys in order, hashed to 64 bits', () => {
      const { text, values } = PgAdvisoryLocks.statement(['b', 'a', 'b']);

      expect(text).toContain('pg_advisory_xact_lock(hashtextextended(key, 0))');
      expect(text).toContain('DISTINCT unnest($1::text[])');
      expect(text).toContain('ORDER BY key');
      expect(values).toEqual([['b', 'a', 'b']]);
    });

    it('should copy the keys', () => {
      const keys = ['a'];
      const { values } = PgAdvisoryLocks.statement(keys);

      expect(values[0]).not.toBe(keys);
    });
  });

  describe('transaction', () => {
    let database: FakeDatabase;

    beforeEach(() => {
      database = new FakeDatabase();
    });

    it('should not open a transaction before it is subscribed', () => {
      PgAdvisoryLocks.transaction(database, ['a'], () => of(1));

      expect(database.transactions).toEqual([]);
    });

    it('should take the locks first, then run the work in the same transaction', async () => {
      const result = await firstValueFrom(
        PgAdvisoryLocks.transaction(database, ['organization:1'], session => session.query('INSERT', []).then(() => 'done')),
      );

      expect(result).toBe('done');
      expect(database.transactions).toEqual([
        {
          isolationLevel: 'READ COMMITTED',
          queries: [PgAdvisoryLocks.statement(['organization:1']), { text: 'INSERT', values: [] }].map(({ text, values }) => [text, values]),
          committed: true,
        },
      ]);
    });

    it('should emit the last value of an observable work', async () => {
      await expect(lastValueFrom(PgAdvisoryLocks.transaction(database, [], () => of(1, 2, 3)))).resolves.toBe(3);
    });

    it('should use the isolation level it is given', async () => {
      await lastValueFrom(PgAdvisoryLocks.transaction(database, [], () => of(1), { isolationLevel: 'SERIALIZABLE' }));

      expect(database.transactions[0]?.isolationLevel).toBe('SERIALIZABLE');
    });

    it('should roll back and error when the work errors', async () => {
      const error = new Error('limit reached');

      await expect(lastValueFrom(PgAdvisoryLocks.transaction(database, ['a'], () => throwError(() => error)))).rejects.toBe(error);
      expect(database.transactions[0]?.committed).toBe(false);
    });

    it('should run one transaction per subscription', async () => {
      const locked = PgAdvisoryLocks.transaction(database, ['a'], () => of(1));

      await lastValueFrom(locked);
      await lastValueFrom(locked);

      expect(database.transactions).toHaveLength(2);
    });

    it('should hand a TypeORM DataSource and EntityManager their EntityManager', () => {
      // Compile-time only: the session is inferred from the last `transaction` overload of TypeORM
      const withDataSource = (dataSource: DataSource) =>
        PgAdvisoryLocks.transaction(dataSource, ['a'], manager => manager.getRepository('note').count());
      const withManager = (manager: EntityManager) =>
        PgAdvisoryLocks.transaction(manager, ['a'], session => session.getRepository('note').count());

      expect([withDataSource, withManager]).toHaveLength(2);
    });
  });
});
