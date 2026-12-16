import { IndexedDbQuotaExceededError } from './errors';

/**
 * The edge between IndexedDB's events and promises: every request and transaction of the package
 * is turned into a promise here, and its errors into the package's errors.
 *
 * The promises settle inside the event's dispatch, so code that continues after them runs while the
 * transaction is still active and can make more requests in it.
 */
export class IdbEvents {
  /**
   * The result of a request
   *
   * @param request The request to wait for
   * @returns Resolves with its result, rejects with its error
   */
  static result<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      request.addEventListener('success', () => resolve(request.result), { once: true });
      request.addEventListener('error', () => reject(IdbEvents.error(request.error)), { once: true });
    });
  }

  /**
   * The end of a transaction
   *
   * @param transaction The transaction to wait for
   * @returns Resolves once it committed, rejects when it aborted
   */
  static done(transaction: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      transaction.addEventListener('complete', () => resolve(), { once: true });
      // Not on `error`: a failed request reports it before the abort sets `transaction.error`
      transaction.addEventListener('abort', () => reject(IdbEvents.error(transaction.error ?? new DOMException('The transaction was aborted', 'AbortError'))), { once: true });
    });
  }

  /**
   * Aborts a transaction that may already have finished
   *
   * @param transaction The transaction to abort
   */
  static abort(transaction: IDBTransaction | null): void {
    try {
      transaction?.abort();
    } catch {
      // It already committed or aborted
    }
  }

  /**
   * An error of IndexedDB as the package reports it: a full quota as {@link IndexedDbQuotaExceededError}, others as they are
   *
   * @param error The error IndexedDB reported
   */
  static error(error: unknown): unknown {
    return (error as Error | null)?.name === 'QuotaExceededError' ? new IndexedDbQuotaExceededError(error) : error;
  }
}
