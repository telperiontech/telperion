/**
 * Anything that runs a parameterized query: a `pg` `Client` or `Pool`, or a TypeORM `DataSource`, `EntityManager` or
 * `QueryRunner`. Read what it answers with {@link pgRows}.
 */
export interface PgQueryable {
  query(text: string, values: unknown[]): Promise<unknown>;
}

/**
 * The name of a table or column: one identifier (`'event'`), or its parts (`['app', 'event']` for `app.event`)
 */
export type PgName = string | readonly string[];

/**
 * The rows of a query's answer, whichever driver ran it: `pg` answers `{ rows }`, TypeORM's `query` the rows
 * themselves
 *
 * @param result What `query` resolved with
 */
export function pgRows<T>(result: unknown): T[] {
  return (result as { rows?: T[] }).rows ?? (result as T[]);
}

/**
 * Quotes a name as an SQL identifier, so it is case-sensitive and may hold any character: `'event'` becomes
 * `"event"`, `['app', 'event']` becomes `"app"."event"`
 *
 * @param name One identifier, or the parts of a qualified one
 */
export function pgIdentifier(name: PgName): string {
  return [name]
    .flat()
    .map(part => `"${part.replaceAll('"', '""')}"`)
    .join('.');
}
