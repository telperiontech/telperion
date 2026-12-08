import { catchError, defer, firstValueFrom, throwError } from 'rxjs';

import { PgErrors } from './pg-errors';

/** Like pg's `DatabaseError` */
class DatabaseError extends Error {
  constructor(
    readonly code: string,
    readonly constraint?: string,
  ) {
    super(`database error ${code}`);
  }
}

/** Like TypeORM's `QueryFailedError` */
class QueryFailedError extends Error {
  constructor(readonly driverError: unknown) {
    super('query failed');
  }
}

class ConflictError extends Error {}

describe('PgErrors', () => {
  const unique = new DatabaseError('23505', 'organizations_slug_key');

  describe('fields and code', () => {
    it('reads a pg error, one wrapped as driverError and one wrapped as cause', () => {
      expect(PgErrors.code(unique)).toBe('23505');
      expect(PgErrors.code(new QueryFailedError(unique))).toBe('23505');
      expect(PgErrors.code(new Error('wrapped', { cause: unique }))).toBe('23505');
      expect(PgErrors.fields(new QueryFailedError(unique))).toBe(unique);
    });

    it.each([new Error('plain'), new QueryFailedError(new Error('plain')), { code: 'ECONNREFUSED' }, { code: 23505 }, 'text', null, undefined])(
      'is undefined for %p',
      error => {
        expect(PgErrors.code(error)).toBeUndefined();
      },
    );
  });

  describe('uniqueViolation', () => {
    const toConflict = PgErrors.uniqueViolation(({ constraint }) => new ConflictError(`taken: ${constraint}`));

    it('rethrows a unique violation as the domain error', () => {
      expect(() => toConflict(new QueryFailedError(unique))).toThrow(new ConflictError('taken: organizations_slug_key'));
    });

    it('rethrows any other error as it is', () => {
      const other = new QueryFailedError(new DatabaseError('23503'));
      const plain = new Error('plain');

      expect(() => toConflict(other)).toThrow(other);
      expect(() => toConflict(plain)).toThrow(plain);
    });

    it('works as a catchError handler', async () => {
      const insert = defer(() => throwError(() => new QueryFailedError(unique))).pipe(catchError(toConflict));

      await expect(firstValueFrom(insert)).rejects.toBeInstanceOf(ConflictError);
    });

    it('works with Promise.catch', async () => {
      await expect(Promise.reject(unique).catch(toConflict)).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('rethrow', () => {
    it('maps each SQLSTATE to its error', () => {
      const handle = PgErrors.rethrow({
        [PgErrors.UNIQUE_VIOLATION]: () => new ConflictError('taken'),
        [PgErrors.FOREIGN_KEY_VIOLATION]: ({ constraint }) => new ConflictError(`missing ${constraint}`),
      });

      expect(() => handle(unique)).toThrow('taken');
      expect(() => handle(new DatabaseError('23503', 'members_user_fkey'))).toThrow('missing members_user_fkey');
      expect(() => handle(new DatabaseError('40001'))).toThrow('database error 40001');
    });

    it('rethrows every error as it is without factories', () => {
      expect(() => PgErrors.rethrow({})(unique)).toThrow(unique);
    });
  });
});
