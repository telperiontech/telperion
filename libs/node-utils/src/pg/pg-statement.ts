/**
 * An SQL statement and its parameters, in the shape of `pg`'s `QueryConfig`: run it with `client.query(statement)`
 * on a `pg` client, or with `manager.query(statement.text, statement.values)` on a TypeORM `EntityManager`
 */
export interface PgStatement {
  readonly text: string;
  readonly values: unknown[];
}
