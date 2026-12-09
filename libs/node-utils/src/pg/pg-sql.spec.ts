import { PgSql } from './pg-sql';

const { sql, raw, join } = PgSql;

describe('PgSql', () => {
  it('should turn interpolated values into parameters', () => {
    expect(sql`SELECT * FROM task WHERE id = ${1} AND status = ANY(${['open']})`.statement()).toEqual({
      text: 'SELECT * FROM task WHERE id = $1 AND status = ANY($2)',
      values: [1, ['open']],
    });
  });

  it('should embed fragments with their parameters', () => {
    const owner = sql`owner_id = ${'ann'}`;

    expect(sql`SELECT * FROM ${raw('task')} WHERE ${owner} AND (${owner} OR id = ${2})`.statement()).toEqual({
      text: 'SELECT * FROM task WHERE owner_id = $1 AND (owner_id = $2 OR id = $3)',
      values: ['ann', 'ann', 2],
    });
  });

  it('should join fragments', () => {
    expect(join([sql`a = ${1}`, sql`b = ${2}`, raw('c')], ' AND ').statement()).toEqual({ text: 'a = $1 AND b = $2 AND c', values: [1, 2] });
    expect(join([], ' AND ').statement()).toEqual({ text: '', values: [] });
  });

  it('should number from a given parameter', () => {
    expect(sql`${1}, ${2}`.statement(3)).toEqual({ text: '$3, $4', values: [1, 2] });
  });

  it('should keep fragments without parameters as they are', () => {
    expect(sql`SELECT 1`.statement()).toEqual({ text: 'SELECT 1', values: [] });
    expect(sql`${raw('a')}${raw('b')}`.statement()).toEqual({ text: 'ab', values: [] });
  });
});
