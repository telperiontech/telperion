import { cond } from '@telperion/js-utils/cond';
import { noop } from '@telperion/js-utils/function/noop';
import { chain } from '@telperion/js-utils/promise/chain';

import { IndexedDbMigrationError, IndexedDbOutdatedError, IndexedDbUnavailableError } from './errors';
import { IdbEvents } from './idb-events';
import { IndexedDbMigration } from './migration';
import { IndexedDbOptions } from './options';

/**
 * Opens a database at the version of its migration list, running the steps it has not run yet.
 *
 * @internal
 */
export class IdbOpen {
  /**
   * @param name The database's name
   * @param options The migration list, and who to tell when the upgrade waits for other tabs
   * @param factory The IndexedDB, read only now: where reading it throws, opening fails as unavailable
   * @returns The connection; rejects with {@link IndexedDbMigrationError}, {@link IndexedDbOutdatedError}
   * or {@link IndexedDbUnavailableError}
   */
  static open(name: string, { migrations, onBlocked = noop }: IndexedDbOptions, factory: () => IDBFactory): Promise<IDBDatabase> {
    return Promise.resolve()
      .then(() => {
        const request = factory().open(name, migrations.length);
        // Settles only when a step fails; a successful upgrade ends with the request's success
        const migrated = new Promise<never>((_, reject) => request.addEventListener('upgradeneeded', event =>
          IdbOpen.#migrate(new IndexedDbMigration(request.result, request.transaction!, (first, second) => factory().cmp(first, second)), event, migrations)
            .catch(error => reject((IdbEvents.abort(request.transaction), error))),
        ));

        request.addEventListener('blocked', onBlocked);

        return Promise.race([migrated, IdbEvents.result(request)]);
      })
      .catch(error => Promise.reject(IdbOpen.#error(error)));
  }

  /** Runs the steps after the database's version, one after the other, in the upgrade transaction */
  static #migrate(migration: IndexedDbMigration, { oldVersion }: IDBVersionChangeEvent, migrations: IndexedDbOptions['migrations']): Promise<void> {
    return chain(migrations.slice(oldVersion).map((step, index) => () =>
      Promise.resolve()
        .then(() => step(migration))
        .then(noop, cause => Promise.reject(new IndexedDbMigrationError(oldVersion + index + 1, cause))),
    ));
  }

  /** An error of opening as the package reports it */
  static #error(error: unknown): unknown {
    return cond(
      [error instanceof IndexedDbMigrationError, () => error],
      [(error as Error | null)?.name === 'VersionError', () => new IndexedDbOutdatedError(error)],
      [true, () => new IndexedDbUnavailableError(error)],
    );
  }
}
