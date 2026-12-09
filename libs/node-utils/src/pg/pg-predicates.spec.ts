import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { PREDICATE_CONFORMANCE } from '@telperion/js-utils/predicate/conformance';
import type { Predicate } from '@telperion/js-utils/predicate';

import { PgPredicates } from './pg-predicates';
import { PgSql } from './pg-sql';

const { sql, raw } = PgSql;

describe('PgPredicates', () => {
  let db: ChildProcess;

  beforeAll(async () => {
    db = fork(join(__dirname, 'pg-predicates.pglite.cjs'));
    await once(db, 'message');
  }, 30_000);

  afterAll(() => {
    db.disconnect();
  });

  /** The rows of a query, one query at a time */
  const query = async <T>(text: string, values: unknown[]): Promise<T[]> => {
    const answer = once(db, 'message') as Promise<[{ rows?: T[]; error?: string }]>;

    db.send({ text, values });

    const [{ rows, error }] = await answer;

    return rows ?? Promise.reject(new Error(`${error}
${text}`));
  };  /** Whether a record passes, by the compiler, against a real Postgres */
  const test = async (predicates: PgPredicates, predicate: Predicate, record: unknown): Promise<boolean> => {
    const where = predicates.compile(predicate, { column: PgPredicates.jsonb('record.doc') });
    const { text, values } = sql`SELECT ${where} AS result FROM (SELECT ${JSON.stringify(record)}::jsonb AS doc) AS record`.statement();
    const [row] = await query<{ result: boolean }>(text, values);

    return row?.result ?? false;
  };

  describe('conformance', () => {
    const predicates = new PgPredicates();

    it.each(PREDICATE_CONFORMANCE)('$name', async ({ record, predicate, expected }) => {
      expect(await test(predicates, predicate, record)).toBe(expected);
    });
  });

  describe('options', () => {
    const checked: PgPredicates.Operator = (value, arg) => sql`(${value} IS NOT DISTINCT FROM 'true'::jsonb) = ${arg}::boolean`;
    const predicates = new PgPredicates({
      ops: { ...PgPredicates.CORE, checked, regex: PgPredicates.REGEX },
      empty: value => sql`${PgPredicates.empty(value)} OR ${value} = 'false'::jsonb`,
    });

    it('should run operators of its own', async () => {
      expect(await test(predicates, { field: 'ready', op: 'checked', value: true }, { ready: true })).toBe(true);
      expect(await test(predicates, { field: 'ready', op: 'checked', value: false }, {})).toBe(true);
    });

    it('should share its emptiness with the operators', async () => {
      expect(await test(predicates, { field: 'ready', op: 'empty', value: true }, { ready: false })).toBe(true);
      expect(await test(predicates, { field: 'ready', op: 'in', value: [false] }, { ready: false })).toBe(false);
    });

    it('should match patterns when regex is registered', async () => {
      expect(await test(predicates, { field: 'code', op: 'regex', value: '^[A-Z]{2}-\\d+$' }, { code: 'AB-12' })).toBe(true);
      expect(await test(predicates, { field: 'code', op: 'regex', value: '^\\d+$' }, { code: 12 })).toBe(false);
    });

    it('should throw on an operator it does not have', () => {
      expect(() => new PgPredicates().compile({ field: 'a', op: 'regex', value: 'a' }, { column: PgPredicates.jsonb('doc') })).toThrow(TypeError);
    });
  });

  describe('compile', () => {
    it('should keep fields and arguments out of the SQL text', () => {
      const { text, values } = new PgPredicates()
        .compile({ all: [{ field: "x'; DROP TABLE t; --", op: 'eq', value: "'; DROP TABLE t; --" }] }, { column: PgPredicates.jsonb('t.doc') })
        .statement();

      expect(text).not.toContain('DROP');
      expect(values).toEqual([`x'; DROP TABLE t; --`, `"'; DROP TABLE t; --"`]);
    });

    it('should number parameters after those before it', () => {
      const where = new PgPredicates().compile({ field: 'a', op: 'eq', value: 1 }, { column: field => sql`${raw('doc')} -> ${field}::text` });

      expect(sql`SELECT * FROM t WHERE id = ${7} AND ${where}`.statement()).toEqual({
        text: `SELECT * FROM t WHERE id = $1 AND COALESCE((COALESCE(doc -> $2::text, 'null'::jsonb) = $3::jsonb), FALSE)`,
        values: [7, 'a', '1'],
      });
    });
  });
});
