import { type Predicate, type PredicateRule, Predicates } from '@telperion/js-utils/predicate';

import { PgSql } from './pg-sql';

const { sql, raw } = PgSql;

/**
 * #### Postgres predicates
 *
 * Compiles predicates of `@telperion/js-utils/predicate` to a Postgres condition over `jsonb` values, so the database
 * filters rows the way `Predicates.test` filters records. The built-in operators answer the shared conformance table
 * (`@telperion/js-utils/predicate/conformance`) exactly as the JavaScript engine does: lists match when any item does,
 * empty values are never `in`, comparisons never cross types, strings compare by code unit (`COLLATE "C"`), and a
 * missing value is SQL `NULL`, which no rule turns into `NULL` (so `not` stays the opposite).
 *
 * - `column` says where a field's value is, as a `jsonb` fragment; {@link PgPredicates.jsonb} reads a key of a `jsonb`
 *   column. Field names and arguments are parameters, never SQL text.
 * - Register an operator of your own as SQL next to its JavaScript twin: `{ ...PgPredicates.CORE, checked }`, and give
 *   the engine's `empty` option a twin here when it differs from the default.
 * - Check predicates of unknown origin with `Predicates.check` first: the compiler trusts its input.
 *
 * * * *
 * Example:
 * ```typescript
 * import { PgPredicates } from "@telperion/node-utils/pg";
 *
 * const predicates = new PgPredicates();
 * const where = predicates.compile(predicate, { column: PgPredicates.jsonb('item.values') });
 * const { text, values } = PgSql.sql`SELECT id FROM item WHERE project_id = ${projectId} AND ${where}`.statement();
 *
 * await client.query(text, values);
 * ```
 * * * *
 */
export class PgPredicates {
  /** The built-in operators, twins of `Predicates.CORE` */
  static readonly CORE = {
    eq: (value, arg) => sql`COALESCE(${value}, 'null'::jsonb) = ${PgPredicates.#json(arg)}`,
    ne: (value, arg) => sql`COALESCE(${value}, 'null'::jsonb) <> ${PgPredicates.#json(arg)}`,
    in: (value, arg, context) => PgPredicates.#among(value, arg, context),
    notIn: (value, arg, context) => sql`NOT ${PgPredicates.#among(value, arg, context)}`,
    gt: (value, arg) => PgPredicates.#compare(value, '>', arg),
    gte: (value, arg) => PgPredicates.#compare(value, '>=', arg),
    lt: (value, arg) => PgPredicates.#compare(value, '<', arg),
    lte: (value, arg) => PgPredicates.#compare(value, '<=', arg),
    empty: (value, arg, context) => sql`(${context.empty(value)}) = ${arg}::boolean`,
    contains: (value, arg) => sql`jsonb_typeof(${value}) = 'string' AND strpos(${value} #>> '{}', ${arg}::text) > 0`,
    startsWith: (value, arg) => sql`jsonb_typeof(${value}) = 'string' AND starts_with(${value} #>> '{}', ${arg}::text)`,
  } as const satisfies PgPredicates.Operators;

  /** The opt-in `regex` operator, a twin of `Predicates.REGEX`; Postgres patterns differ from JavaScript ones in places */
  static readonly REGEX: PgPredicates.Operator = (value, arg) => sql`jsonb_typeof(${value}) = 'string' AND (${value} #>> '{}') ~ ${arg}::text`;

  readonly #ops: ReadonlyMap<string, PgPredicates.Operator>;
  readonly #context: PgPredicates.Context;

  constructor(options: PgPredicates.Options = {}) {
    this.#ops = new Map(Object.entries(options.ops ?? PgPredicates.CORE));
    this.#context = { empty: options.empty ?? PgPredicates.empty };
  }

  /**
   * The predicate as a boolean SQL condition; embed it in a query with `PgSql.sql`, or number its parameters with
   * `statement()`
   *
   * @throws TypeError when a rule names an operator the compiler does not have
   */
  compile(predicate: Predicate<PredicateRule>, { column }: PgPredicates.CompileOptions): PgSql {
    return Predicates.fold<PredicateRule, PgSql>(predicate, {
      all: conditions => sql`(${PgSql.join([raw('TRUE'), ...conditions], ' AND ')})`,
      any: conditions => sql`(${PgSql.join([raw('FALSE'), ...conditions], ' OR ')})`,
      not: condition => sql`(NOT ${condition})`,
      rule: ({ field, op, value }) => sql`COALESCE((${this.#operator(op)(column(field), value, this.#context)}), FALSE)`,
    });
  }

  #operator(op: string): PgPredicates.Operator {
    return this.#ops.get(op) ?? PgPredicates.#unknown(op);
  }

  /** Whether a `jsonb` value is empty by default: SQL `NULL` (missing), `null`, `""` or `[]` */
  static empty(value: PgSql): PgSql {
    return sql`${value} IS NULL OR ${value} IN ('null'::jsonb, '""'::jsonb, '[]'::jsonb)`;
  }

  /**
   * A `column` option that reads a field as a key of a `jsonb` column: `PgPredicates.jsonb('item.values')` reads
   * `item.values -> $1`. The column is SQL text: never pass text from users.
   */
  static jsonb(column: string): (field: string) => PgSql {
    return field => sql`${raw(column)} -> ${field}::text`;
  }

  /** Whether some item of the value, empty ones left out, equals an item of the list */
  static #among(value: PgSql, list: unknown, { empty }: PgPredicates.Context): PgSql {
    const item = raw('predicate_item.value');

    return sql`EXISTS (SELECT 1 FROM jsonb_array_elements(CASE jsonb_typeof(${value}) WHEN 'array' THEN ${value} ELSE jsonb_build_array(${value}) END) AS predicate_item(value) WHERE NOT (${empty(item)}) AND ${item} IN (SELECT jsonb_array_elements(${PgPredicates.#json(list)})))`;
  }

  /** Both numbers (as `jsonb`, so nothing is cast) or both strings by code unit, else no comparison holds */
  static #compare(value: PgSql, operator: string, arg: unknown): PgSql {
    const json = PgPredicates.#json(arg);

    return sql`jsonb_typeof(${value}) = jsonb_typeof(${json}) AND CASE jsonb_typeof(${value}) WHEN 'number' THEN ${value} ${raw(operator)} ${json} WHEN 'string' THEN (${value} #>> '{}') COLLATE "C" ${raw(operator)} (${json} #>> '{}') COLLATE "C" END`;
  }

  static #json(value: unknown): PgSql {
    return sql`${JSON.stringify(value ?? null)}::jsonb`;
  }

  static #unknown(op: string): never {
    throw new TypeError(`Unknown predicate operator: ${op}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the compiler types belong to PgPredicates
export namespace PgPredicates {
  /** What an operator may ask of the compiler, so all operators share one meaning of emptiness */
  export interface Context {
    /** Whether a `jsonb` value counts as empty, as a boolean condition */
    empty(value: PgSql): PgSql;
  }

  /** An operator: the condition that a `jsonb` value (SQL `NULL` when missing) passes against the rule's argument */
  export type Operator = (value: PgSql, arg: unknown, context: Context) => PgSql;

  /** Operators by name */
  export type Operators = Readonly<Record<string, Operator>>;

  /** How a compiler is made */
  export interface Options {
    /** The operators, by name; {@link PgPredicates.CORE} by default */
    readonly ops?: Operators;
    /** Whether a `jsonb` value counts as empty; {@link PgPredicates.empty} by default */
    readonly empty?: (value: PgSql) => PgSql;
  }

  /** How a predicate is compiled */
  export interface CompileOptions {
    /** The `jsonb` value a field names, see {@link PgPredicates.jsonb} */
    readonly column: (field: string) => PgSql;
  }
}
