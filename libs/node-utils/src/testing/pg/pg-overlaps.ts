/**
 * Finds queries sent on a Postgres connection that is still running another one, e.g. `Promise.all` inside a
 * transaction. `pg` 8 puts them into a queue, so nothing runs faster and a mistake goes unseen; `pg` 9 refuses them.
 * `pg` itself warns once per process, without the place.
 *
 * For tests only: it watches `client.query()` of the given class, and changes nothing about what a query does.
 *
 * ```typescript
 * import { Client } from 'pg';
 * import { PgOverlaps } from '@telperion/node-utils/testing/pg';
 *
 * const overlaps = PgOverlaps.watch(Client);
 *
 * afterEach(() => overlaps.expectNone()); // fails with the statement and the place that sent it
 * afterAll(() => overlaps.stop());
 * ```
 *
 * It counts queries that answer with a promise, as TypeORM's do. Queries with a callback, streams and cursors are not
 * watched. Every connection of the class is, also those of a pool and of an ORM.
 */
export class PgOverlaps {
  /** Frames kept of a query's place: the callers of an ORM's query are far down */
  static readonly #STACK_DEPTH = 50;

  /** Stack frames that are not the place to look at: Node.js, and packages (the ORM, `pg` itself) */
  static readonly #FOREIGN_FRAME = /node:|[\\/]node_modules[\\/]/;

  readonly #found: Error[] = [];
  readonly #running = new WeakMap<object, number>();

  /**
   * Stops watching. Watches of the same class end in the reverse order they began.
   */
  readonly stop: () => void;

  private constructor({ prototype }: PgOverlaps.ClientClass) {
    const { query } = prototype;
    const watched = this.#watched(query);

    prototype.query = watched;
    this.stop = () => {
      prototype.query = query;
    };
  }

  /**
   * Watches every connection of a `pg` client class, those already open too
   *
   * @param client `Client` of the `pg` the code under test uses
   */
  static watch(client: PgOverlaps.ClientClass): PgOverlaps {
    return new PgOverlaps(client);
  }

  /**
   * Throws when a query was sent beside another one since the last call, and starts over
   *
   * @throws AggregateError whose message lists each statement and where it was sent, and whose `errors` have the stacks
   */
  expectNone(): void {
    const found = this.#found.splice(0);

    if (found.length > 0) {
      throw new AggregateError(
        found,
        ['Queries were sent on a connection that was still running another one; await them one after another:', ...found.map(error => `- ${error.message}\n  ${PgOverlaps.#place(error)}`)].join('\n'),
      );
    }
  }

  /**
   * `query`, which also notes the call when the connection has a query running
   */
  #watched(query: PgOverlaps.Query): PgOverlaps.Query {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the client is `this` in the function below
    const overlaps = this;

    return function watchedQuery(this: object, ...args: unknown[]): unknown {
      const answer = query.apply(this, args);

      if (answer instanceof Promise && overlaps.#count(this, 1) > 1) {
        overlaps.#found.push(PgOverlaps.#sent(args[0], watchedQuery));
      }

      if (answer instanceof Promise) {
        const ended = () => void overlaps.#count(this, -1);

        // Before anyone else waits for the answer, so the next query of an `await` is not beside this one
        answer.then(ended, ended);
      }

      return answer;
    };
  }

  /**
   * Changes how many queries the connection runs, and tells the new number
   */
  #count(client: object, by: number): number {
    const running = (this.#running.get(client) ?? 0) + by;

    this.#running.set(client, running);

    return running;
  }

  /**
   * An error that says what was sent, with the stack of who sent it
   */
  static #sent(query: unknown, below: PgOverlaps.Query): Error {
    const text = typeof query === 'string' ? query : (query as { text?: string } | null)?.text;
    const error = new Error(String(text).replaceAll(/\s+/g, ' ').trim());
    const { stackTraceLimit } = Error;

    Error.stackTraceLimit = PgOverlaps.#STACK_DEPTH;
    Error.captureStackTrace(error, below);
    Error.stackTraceLimit = stackTraceLimit;

    return error;
  }

  /**
   * The first frame in the project's own code, else the first one
   */
  static #place({ stack = '' }: Error): string {
    const frames = stack.split('\n').map(line => line.trim()).filter(line => line.startsWith('at '));

    return frames.find(frame => !PgOverlaps.#FOREIGN_FRAME.test(frame)) ?? frames[0] ?? 'at an unknown place';
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the types belong to PgOverlaps
export namespace PgOverlaps {
  /**
   * `query` of a `pg` client, as far as {@link PgOverlaps} knows it
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the overloads of `pg` take different arguments
  export type Query = (...args: any[]) => unknown;

  /**
   * A `pg` client class: `Client` of `pg`
   */
  export interface ClientClass {
    readonly prototype: { query: Query };
  }
}
