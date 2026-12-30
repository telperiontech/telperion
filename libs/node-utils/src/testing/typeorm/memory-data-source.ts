import {
  EntityMetadataNotFoundError,
  type DataSource,
  type DeepPartial,
  type EntityManager,
  type EntityTarget,
  type InsertResult,
  type ObjectLiteral,
  type Repository,
} from 'typeorm';

import { MemoryRepository, type MemoryRepositoryConflict, type MemoryRepositoryOptions } from './memory-repository';

/**
 * TypeORM's transaction isolation levels (`'SERIALIZABLE'`, …), taken from `EntityManager.transaction`
 * because TypeORM's root does not export its `IsolationLevel` type
 */
export type MemoryDataSourceIsolationLevel = Parameters<EntityManager['transaction']>[0];

/**
 * A unit of work run inside {@link MemoryDataSource.transaction}
 */
export type MemoryDataSourceWork<T> = (manager: EntityManager) => Promise<T>;

/**
 * Arguments of both `transaction` overloads
 */
type TransactionArguments<T> = [work: MemoryDataSourceWork<T>] | [isolationLevel: MemoryDataSourceIsolationLevel, work: MemoryDataSourceWork<T>];

/**
 * Just enough of a TypeORM `DataSource` for unit tests of code that uses transactions:
 * a {@link MemoryRepository} per registered entity, `getRepository`, `manager` and `transaction`.
 *
 * A transaction whose work throws (or rejects) is rolled back: every registered repository gets back
 * the rows it had before the transaction started.
 *
 * Not supported:
 * - isolation: the isolation level is accepted and ignored, and other calls see a transaction's changes at once
 * - locks: `lock` in find options is ignored
 * - column defaults: only what {@link MemoryRepositoryOptions} configures (primary key, create and update dates) is filled in
 * - `relations`: repositories are independent, nothing is joined or cascaded
 *
 * `find` returns the stored objects and `update` changes them in place, so read the values you need
 * (e.g. the old value for an audit entry) before calling `update`.
 * After a rollback the repositories hold copies of the earlier rows, so find rows again instead of reusing references.
 *
 * ```typescript
 * import { MemoryDataSource } from '@telperion/node-utils/testing/typeorm';
 *
 * const db = new MemoryDataSource();
 * const projects = db.register(Project, { createDateColumn: 'createdAt' });
 * const service = new ProjectService(db.asDataSource());
 *
 * await expect(service.createWithInvalidMembers()).rejects.toThrow();
 * expect(projects.rows).toEqual([]);
 * ```
 */
export class MemoryDataSource {
  readonly #repositories = new Map<EntityTarget<ObjectLiteral>, MemoryRepository<ObjectLiteral>>();

  /**
   * The entity manager of the data source, also handed to transaction work: `getRepository`,
   * `transaction`, `insert` and `upsert`
   */
  readonly manager: EntityManager = {
    getRepository: <T extends ObjectLiteral>(entity: EntityTarget<T>) => this.getRepository(entity),
    transaction: <T>(...args: TransactionArguments<T>) => this.#transaction(args),
    insert: <T extends ObjectLiteral>(entity: EntityTarget<T>, values: DeepPartial<T> | DeepPartial<T>[]): Promise<InsertResult> => this.repository(entity).insert(values),
    upsert: <T extends ObjectLiteral>(entity: EntityTarget<T>, values: DeepPartial<T> | DeepPartial<T>[], conflict: MemoryRepositoryConflict<T>): Promise<InsertResult> =>
      this.repository(entity).upsert(values, conflict),
  } as unknown as EntityManager;

  readonly #dataSource = {
    manager: this.manager,
    getRepository: this.manager.getRepository,
    transaction: this.manager.transaction,
  } as unknown as DataSource;

  /**
   * Adds an in-memory repository for the entity (replacing an earlier one) and returns it, for seeding and assertions
   *
   * @param entity The entity target the code under test passes to `getRepository`
   * @param options Options of the repository
   */
  register<T extends ObjectLiteral>(entity: EntityTarget<T>, options?: MemoryRepositoryOptions<T>): MemoryRepository<T> {
    const repository = new MemoryRepository<T>(options);

    this.#repositories.set(entity, repository as unknown as MemoryRepository<ObjectLiteral>);

    return repository;
  }

  /**
   * The in-memory repository of a registered entity
   *
   * @throws EntityMetadataNotFoundError when the entity is not registered, like TypeORM for unknown entities
   */
  repository<T extends ObjectLiteral>(entity: EntityTarget<T>): MemoryRepository<T> {
    return (this.#repositories.get(entity) ?? MemoryDataSource.#notRegistered(entity)) as unknown as MemoryRepository<T>;
  }

  /**
   * The repository of a registered entity, as the TypeORM type
   *
   * @throws EntityMetadataNotFoundError when the entity is not registered
   */
  getRepository<T extends ObjectLiteral>(entity: EntityTarget<T>): Repository<T> {
    return this.repository(entity).asRepository();
  }

  /**
   * Runs the work with {@link manager}; when it throws or rejects, restores every repository's rows and rethrows.
   * The isolation level is ignored.
   */
  transaction<T>(work: MemoryDataSourceWork<T>): Promise<T>;
  transaction<T>(isolationLevel: MemoryDataSourceIsolationLevel, work: MemoryDataSourceWork<T>): Promise<T>;
  transaction<T>(...args: TransactionArguments<T>): Promise<T> {
    return this.#transaction(args);
  }

  /**
   * Casts to the TypeORM type the code under test injects
   */
  asDataSource(): DataSource {
    return this.#dataSource;
  }

  /**
   * Shared by {@link transaction} and `manager.transaction`, which take the same overloads
   */
  #transaction<T>(args: TransactionArguments<T>): Promise<T> {
    const work = args.length === 1 ? args[0] : args[1];
    const rollback = this.#snapshot();

    return new Promise<T>(resolve => resolve(work(this.manager))).catch((error: unknown) => {
      rollback();

      throw error;
    });
  }

  /**
   * Copies the rows of every repository and returns a function that puts the copies back
   */
  #snapshot(): () => void {
    const saved = [...this.#repositories.values()].map(repository => ({ repository, rows: repository.rows.map(row => ({ ...row })) }));

    return () => saved.forEach(({ repository, rows }) => repository.rows.splice(0, repository.rows.length, ...rows));
  }

  static #notRegistered(entity: EntityTarget<ObjectLiteral>): never {
    throw new EntityMetadataNotFoundError(entity);
  }
}
