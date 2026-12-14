import type { OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { interval, type Observable, Subject, takeUntil } from 'rxjs';

/**
 * Runs a relay for as long as the application does: it starts at bootstrap and stops at shutdown (enable the
 * shutdown hooks, `app.enableShutdownHooks()`, so a batch in flight is not followed by another).
 * {@link PgRelayModule} provides it.
 */
export class PgRelayRunner implements OnApplicationBootstrap, OnApplicationShutdown {
  readonly #shutdown = new Subject<void>();

  /**
   * @param relay What to run, e.g. a `PgRelay` of `@telperion/node-utils/pg`
   * @param poll How often the relay looks at the outbox, in ms
   */
  constructor(
    private readonly relay: PgRelayRunner.Relay,
    private readonly poll: number,
  ) {}

  onApplicationBootstrap(): void {
    this.relay.run(interval(this.poll)).pipe(takeUntil(this.#shutdown)).subscribe();
  }

  onApplicationShutdown(): void {
    this.#shutdown.next();
    this.#shutdown.complete();
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the type belongs to PgRelayRunner
export namespace PgRelayRunner {
  /**
   * What a runner runs: a `PgRelay`, or anything with its `run`
   */
  export interface Relay {
    run(ticks: Observable<unknown>): Observable<unknown>;
  }
}
