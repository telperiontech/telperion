import type { PgStatement } from './pg-statement';

/**
 * #### Postgres SQL fragment
 *
 * A piece of SQL with its parameters, built with the {@link PgSql.sql} template tag: every interpolated value becomes
 * a parameter, every interpolated fragment is embedded with its own parameters, so fragments compose without
 * counting `$n` by hand and values never end up in the SQL text. {@link PgSql.statement} numbers the parameters.
 *
 * * * *
 * Example:
 * ```typescript
 * import { PgSql } from "@telperion/node-utils/pg";
 *
 * const { sql, raw } = PgSql;
 * const owner = sql`owner_id = ${ownerId}`;
 * const statement = sql`SELECT * FROM ${raw('task')} WHERE ${owner} AND status = ANY(${['open', 'review']})`.statement();
 * // { text: 'SELECT * FROM task WHERE owner_id = $1 AND status = ANY($2)', values: [ownerId, ['open', 'review']] }
 * ```
 * * * *
 */
export class PgSql {
  /**
   * @param strings The SQL around the parameters: one more than there are parameters
   * @param values The parameters
   */
  private constructor(
    readonly strings: readonly string[],
    readonly values: readonly unknown[],
  ) {}

  /**
   * The fragment as a statement with numbered parameters
   *
   * @param first The number of the first parameter, for a fragment that follows parameters of its own
   */
  statement(first = 1): PgStatement {
    return {
      text: this.strings.reduce((text, string, index) => `${text}$${first + index - 1}${string}`),
      values: [...this.values],
    };
  }

  /** A fragment of SQL: interpolated fragments are embedded, anything else becomes a parameter */
  static sql(strings: TemplateStringsArray, ...values: unknown[]): PgSql {
    return values.reduce<PgSql>((fragment, value, index) => PgSql.#concat(fragment, PgSql.#lift(value), PgSql.raw(strings[index + 1] ?? '')), PgSql.raw(strings[0] ?? ''));
  }

  /** SQL text as it is, without parameters. Never pass text from users: that is what parameters are for. */
  static raw(text: string): PgSql {
    return new PgSql([text], []);
  }

  /** Fragments joined with a separator, e.g. `PgSql.join(conditions, ' AND ')` */
  static join(fragments: readonly PgSql[], separator: string): PgSql {
    return PgSql.#concat(PgSql.raw(''), ...fragments.flatMap(fragment => [PgSql.raw(separator), fragment]).slice(1));
  }

  /** A fragment as it is, any other value as a parameter */
  static #lift(value: unknown): PgSql {
    return value instanceof PgSql ? value : new PgSql(['', ''], [value]);
  }

  static #concat(...fragments: PgSql[]): PgSql {
    return fragments.reduce(
      (left, right) =>
        new PgSql([...left.strings.slice(0, -1), `${left.strings.at(-1) ?? ''}${right.strings[0] ?? ''}`, ...right.strings.slice(1)], [...left.values, ...right.values]),
    );
  }
}
