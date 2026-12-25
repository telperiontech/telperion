import type { WebLockManager } from '@telperion/dom-utils/lock/web-lock';

/**
 * The locks as one context (a tab, a worker) sees them; fits `navigator.locks`
 */
export interface FakeLocksContext extends WebLockManager {
  /**
   * The context is closed or crashes: its locks are freed, its requests leave the queue and are never answered
   */
  die(): void;
}

/** One request, from the moment it is made until its lock is released */
interface FakeLockRequest {
  readonly name: string;
  readonly mode: LockMode;
  /** Aborts when the lock is granted */
  readonly granted: AbortController;
  /** Calls the callback of the request */
  readonly run: () => void;
}

/**
 * Web Locks in memory, for tests: one queue per name, shared by contexts that can die, as tabs do.
 *
 * It knows the modes `exclusive` and `shared` and the `signal` option; `ifAvailable` and `steal` are not supported and
 * reject. Locks are granted asynchronously, as in browsers.
 *
 * ```ts
 * import { WebLock } from '@telperion/dom-utils/lock';
 * import { FakeLocks } from '@telperion/dom-utils/lock/testing';
 *
 * const locks = new FakeLocks();
 * const [first, second] = [locks.context(), locks.context()];
 *
 * new WebLock('leader', { locks: first }).hold().subscribe();
 * new WebLock('leader', { locks: second }).hold().subscribe(() => console.log('second leads'));
 *
 * first.die(); // second leads
 *
 * // Or for code that reads the global
 * vi.stubGlobal('navigator', { locks: locks.context() });
 * ```
 */
export class FakeLocks {
  /** The locks held and waited for, in the order they were requested */
  #requests: readonly FakeLockRequest[] = [];

  /**
   * Adds a context, with the same locks as every other context of this instance
   */
  context(): FakeLocksContext {
    const life = new AbortController();

    return {
      request: ((name: string, ...rest: [LockGrantedCallback<unknown>] | [LockOptions, LockGrantedCallback<unknown>]) => {
        // The callback is last, and the options before it may be left out
        const [callback, options = {}] = [...rest].reverse() as [LockGrantedCallback<unknown>, LockOptions?];

        return this.#request(name, options, callback, life.signal);
      }) as WebLockManager['request'],
      query: async () => ({
        held: this.#snapshot(true),
        pending: this.#snapshot(false),
      }),
      die: () => life.abort(),
    };
  }

  #request(name: string, { mode = 'exclusive', signal, ifAvailable, steal }: LockOptions, callback: LockGrantedCallback<unknown>, life: AbortSignal): Promise<unknown> {
    return new Promise((resolve, reject) => {
      // Nobody hears a dead context
      if (life.aborted) return;

      if (ifAvailable || steal) throw new DOMException('FakeLocks supports neither ifAvailable nor steal', 'NotSupportedError');

      signal?.throwIfAborted();

      const granted = new AbortController();
      const request: FakeLockRequest = {
        name,
        mode,
        granted,
        run: () => {
          granted.abort();
          void (async () => callback({ name, mode }))().then(resolve, reject).finally(() => this.#remove(request));
        },
      };

      // The caller's signal counts only while the request waits
      signal?.addEventListener('abort', () => (this.#remove(request), reject(signal.reason)), { once: true, signal: granted.signal });
      life.addEventListener('abort', () => this.#remove(request), { once: true });

      this.#requests = [...this.#requests, request];
      this.#grant();
    });
  }

  #remove(request: FakeLockRequest): void {
    this.#requests = this.#requests.filter(other => other !== request);
    this.#grant();
  }

  /** Runs every waiting request that nothing ahead of it keeps out */
  #grant(): void {
    queueMicrotask(() =>
      this.#requests
        .filter(({ granted }) => !granted.signal.aborted)
        .filter(request => this.#ahead(request).every(({ mode }) => mode === 'shared' && request.mode === 'shared'))
        .forEach(({ run }) => run()),
    );
  }

  #ahead(request: FakeLockRequest): readonly FakeLockRequest[] {
    return this.#requests.slice(0, this.#requests.indexOf(request)).filter(({ name }) => name === request.name);
  }

  #snapshot(held: boolean): LockInfo[] {
    return this.#requests.filter(({ granted }) => granted.signal.aborted === held).map(({ name, mode }) => ({ name, mode }));
  }
}
