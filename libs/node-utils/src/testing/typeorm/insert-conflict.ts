import { QueryFailedError } from 'typeorm';

import { ColumnValues } from './column-values';

type Properties = Readonly<Record<string, unknown>>;

/**
 * What Postgres refuses when rows are added, as the errors TypeORM reports it with
 */
export abstract class InsertConflict {
  /** SQLSTATE `unique_violation` */
  static readonly #UNIQUE_VIOLATION = '23505';

  /** SQLSTATE `cardinality_violation` */
  static readonly #CARDINALITY_VIOLATION = '21000';

  /**
   * `true` when every one of the properties is equal; one that is `null` or missing equals nothing, as in SQL
   */
  static matches(a: object, b: object, paths: readonly string[]): boolean {
    return paths.every(path => !ColumnValues.isNull((a as Properties)[path]) && ColumnValues.equals((a as Properties)[path], (b as Properties)[path]));
  }

  /**
   * Throws a unique violation when the key of an entity is one of the rows', or another entity's
   */
  static assertFree(entities: readonly object[], rows: readonly object[], key: string): void {
    entities
      .filter((entity, index) => [...rows, ...entities.slice(0, index)].some(other => InsertConflict.matches(other, entity, [key])))
      .forEach(entity => InsertConflict.#fail(InsertConflict.#UNIQUE_VIOLATION, 'duplicate key value violates unique constraint', `Key (${key})=(${String((entity as Properties)[key])}) already exists.`));
  }

  /**
   * Throws a cardinality violation when two entities of one `upsert` are the same row
   */
  static assertEachOnce(entities: readonly object[], paths: readonly string[]): void {
    entities
      .filter((entity, index) => entities.slice(0, index).some(other => InsertConflict.matches(other, entity, paths)))
      .forEach(() => InsertConflict.#fail(InsertConflict.#CARDINALITY_VIOLATION, 'ON CONFLICT DO UPDATE command cannot affect row a second time'));
  }

  static #fail(code: string, message: string, detail?: string): never {
    throw new QueryFailedError('INSERT', [], Object.assign(new Error(message), { code, detail }));
  }
}
