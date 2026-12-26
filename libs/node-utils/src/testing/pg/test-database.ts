import { randomBytes } from 'node:crypto';

/**
 * An empty Postgres database for the tests of one spec, reached by its URL like any other, so the code under test
 * connects with its own driver, pool and migrations.
 *
 * - **By default** it is [PGlite](https://pglite.dev), Postgres in WebAssembly, on a free port of `127.0.0.1`: no
 *   Docker, no server. It runs one session, so its clients must use a pool of {@link TestDatabase.poolSize} (1).
 * - **With `external`**, the URL of a real Postgres server (13 or later), it is a new database there with a random
 *   name, dropped by {@link TestDatabase.stop}. The database in the URL is only connected to, never changed; its user
 *   needs `CREATEDB`. Requests run at the same time there, so races can be tested ({@link TestDatabase.concurrent}).
 *
 * ```typescript
 * import { TestDatabase } from '@telperion/node-utils/testing/pg';
 *
 * const database = await TestDatabase.start({ external: process.env.TEST_DATABASE_URL });
 *
 * const app = await startApi({ DATABASE_URL: database.url, DATABASE_POOL_SIZE: String(database.poolSize) });
 * // … requests …
 * await app.close();
 * await database.stop();
 * ```
 *
 * Requires `@electric-sql/pglite` and `@electric-sql/pglite-socket`, or `pg` for an `external` server, in your project.
 */
export class TestDatabase {
  /** What an external server's database takes at once: Postgres' usual pool */
  static readonly #EXTERNAL_POOL_SIZE = 10;

  /**
   * The database's connection URL
   */
  readonly url: string;

  /**
   * How many connections the code under test may open: 1 for PGlite, whose connections would share one session and mix
   * their transactions, 10 for an external server
   */
  readonly poolSize: number;

  readonly #stop: () => Promise<void>;

  private constructor(url: string, poolSize: number, stop: () => Promise<void>) {
    this.url = url;
    this.poolSize = poolSize;
    this.#stop = stop;
  }

  /**
   * Whether requests run at the same time, so that a test of a race means something
   */
  get concurrent(): boolean {
    return this.poolSize > 1;
  }

  /**
   * Starts an empty database
   *
   * @param options Where the database lives
   */
  static start({ external }: TestDatabase.Options = {}): Promise<TestDatabase> {
    return external ? TestDatabase.#external(external) : TestDatabase.#pglite();
  }

  /**
   * Ends the database and what is in it: stops PGlite, or drops the database on the external server along with the
   * connections still open to it
   */
  stop(): Promise<void> {
    return this.#stop();
  }

  static async #pglite(): Promise<TestDatabase> {
    const [{ PGlite }, { PGLiteSocketServer }] = await Promise.all([import('@electric-sql/pglite'), import('@electric-sql/pglite-socket')]);
    const db = await PGlite.create();
    // The second connection is for a client that reconnects before its last connection is gone
    const server = new PGLiteSocketServer({ db, port: 0, host: '127.0.0.1', maxConnections: 2 });
    await server.start();

    return new TestDatabase(`postgres://postgres:postgres@${server.getServerConn()}/postgres`, 1, async () => {
      await server.stop();
      await db.close();
    });
  }

  static async #external(server: string): Promise<TestDatabase> {
    const name = `test_${randomBytes(6).toString('hex')}`;
    const url = new URL(server);
    url.pathname = `/${name}`;
    await TestDatabase.#run(server, `CREATE DATABASE "${name}"`);

    return new TestDatabase(url.href, TestDatabase.#EXTERNAL_POOL_SIZE, () => TestDatabase.#run(server, `DROP DATABASE "${name}" WITH (FORCE)`));
  }

  /**
   * Runs one statement on a connection of its own
   */
  static async #run(connectionString: string, statement: string): Promise<void> {
    const { Client } = await import('pg');
    const client = new Client({ connectionString });

    try {
      await client.connect();
      await client.query(statement);
    } finally {
      await client.end();
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-namespace -- the options belong to TestDatabase
export namespace TestDatabase {
  /**
   * Options of {@link TestDatabase.start}
   */
  export interface Options {
    /**
     * The URL of a Postgres server to make the database on, e.g. an environment variable that CI sets; nothing or
     * `''` starts PGlite
     */
    readonly external?: string | undefined;
  }
}
