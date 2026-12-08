/**
 * What a Postgres error carries: its SQLSTATE `code`, and for constraint violations the constraint's name
 */
export interface PgErrorFields {
  /** The SQLSTATE, e.g. `23505` for a unique violation */
  code: string;
  /** The violated constraint (index) name, for constraint violations */
  constraint?: string;
  /** The server's detail message, e.g. `Key (slug)=(acme) already exists.` */
  detail?: string;
  /** The table, for errors about one */
  table?: string;
}

/**
 * Turns Postgres errors into the errors of your domain, e.g. a unique violation into a 409. Recognizes the errors of
 * `pg` (`DatabaseError`) and the same errors wrapped by an ORM (TypeORM's `QueryFailedError.driverError`, or any error
 * with the database error as `cause`), without depending on either.
 *
 * ```typescript
 * import { PgErrors } from '@telperion/node-utils/pg';
 * import { catchError, defer } from 'rxjs';
 *
 * defer(() => organizations.insert({ slug })).pipe(
 *   catchError(PgErrors.uniqueViolation(() => new ConflictException('The slug is taken'))),
 * );
 * ```
 */
export class PgErrors {
  /** SQLSTATE `unique_violation` */
  static readonly UNIQUE_VIOLATION = '23505';

  /** SQLSTATE `foreign_key_violation` */
  static readonly FOREIGN_KEY_VIOLATION = '23503';

  /** SQLSTATE `not_null_violation` */
  static readonly NOT_NULL_VIOLATION = '23502';

  /** SQLSTATE `check_violation` */
  static readonly CHECK_VIOLATION = '23514';

  /** SQLSTATE `serialization_failure` */
  static readonly SERIALIZATION_FAILURE = '40001';

  /** A SQLSTATE: five digits or upper-case letters */
  static readonly #SQLSTATE = /^[0-9A-Z]{5}$/;

  /**
   * The Postgres fields of an error: of the error itself, or of the database error an ORM wrapped (`driverError` or
   * `cause`); `undefined` for any other error
   *
   * @param error Anything caught
   */
  static fields(error: unknown): PgErrorFields | undefined {
    return PgErrors.#candidates(error).find(
      (candidate): candidate is PgErrorFields => typeof candidate.code === 'string' && PgErrors.#SQLSTATE.test(candidate.code),
    );
  }

  /**
   * The SQLSTATE of an error (see {@link PgErrors.fields}); `undefined` for errors not from Postgres
   *
   * @param error Anything caught
   */
  static code(error: unknown): string | undefined {
    return PgErrors.fields(error)?.code;
  }

  /**
   * A `catchError` handler that rethrows Postgres errors of the given SQLSTATEs as the errors their factory makes; any
   * other error is rethrown as it is
   *
   * @param factories The domain error of each SQLSTATE, made from the Postgres fields (e.g. to tell constraints apart)
   * @returns A handler for `catchError` or `Promise.catch`, which always throws
   */
  static rethrow(factories: Readonly<Record<string, (fields: PgErrorFields) => unknown>>): (error: unknown) => never {
    return error => {
      throw [PgErrors.fields(error)]
        .filter((fields): fields is PgErrorFields => fields !== undefined && Object.hasOwn(factories, fields.code))
        .map(fields => factories[fields.code](fields))[0] ?? error;
    };
  }

  /**
   * A `catchError` handler that rethrows a unique violation (`23505`) as the error `toError` makes, e.g. 409 for a
   * name that is taken; any other error is rethrown as it is
   *
   * @param toError Makes the domain error, from the Postgres fields (e.g. `constraint` to tell unique indexes apart)
   * @returns A handler for `catchError` or `Promise.catch`, which always throws
   */
  static uniqueViolation(toError: (fields: PgErrorFields) => unknown): (error: unknown) => never {
    return PgErrors.rethrow({ [PgErrors.UNIQUE_VIOLATION]: toError });
  }

  /**
   * The error and the errors it wraps, as far as they are objects with fields
   */
  static #candidates(error: unknown): Array<Partial<PgErrorFields>> {
    return [error, (error as { driverError?: unknown } | null)?.driverError, (error as { cause?: unknown } | null)?.cause].filter(
      (candidate): candidate is Partial<PgErrorFields> => typeof candidate === 'object' && candidate !== null,
    );
  }
}
