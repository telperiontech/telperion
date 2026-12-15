/**
 * IndexedDB cannot be used here: there is none (Node, server-side rendering), the browser blocks it
 * (private browsing in some browsers, storage turned off, a sandboxed frame), or it closed the
 * database (e.g. the user cleared the site's data). Fall back to working without the database.
 */
export class IndexedDbUnavailableError extends Error {
  override readonly name = 'IndexedDbUnavailableError';

  /**
   * @param cause What the browser reported, when it reported something
   */
  constructor(cause?: unknown) {
    super('IndexedDB is not available here', { cause });
  }
}

/**
 * The database was opened with a newer version than this code knows, by another tab or a newer
 * release of the app: this code must not touch it any more. Show a "reload the page" notice, or
 * fall back to working without the database.
 */
export class IndexedDbOutdatedError extends Error {
  override readonly name = 'IndexedDbOutdatedError';

  constructor(cause?: unknown) {
    super('The database has a newer version than this code: reload the page', { cause });
  }
}

/**
 * The database was closed with `close()`; it cannot be used any more.
 */
export class IndexedDbClosedError extends Error {
  override readonly name = 'IndexedDbClosedError';

  constructor() {
    super('The database was closed');
  }
}

/**
 * A migration step failed while the database was upgraded. Every step of the upgrade was rolled
 * back: the database is still at the version it had before.
 */
export class IndexedDbMigrationError extends Error {
  override readonly name = 'IndexedDbMigrationError';

  /**
   * @param version The version the failed step upgrades to: its position in the migration list, from 1
   * @param cause What the step threw
   */
  constructor(readonly version: number, cause: unknown) {
    super(`The migration to version ${version} failed`, { cause });
  }
}

/**
 * The browser refused a write because the origin's storage quota is used up. Free some space
 * (delete what can be fetched again) and retry.
 */
export class IndexedDbQuotaExceededError extends Error {
  override readonly name = 'IndexedDbQuotaExceededError';

  /**
   * @param cause The browser's `QuotaExceededError`
   */
  constructor(cause: unknown) {
    super('The storage quota is exceeded', { cause });
  }
}
