import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';

import { Client } from 'pg';

import { TestDatabase } from './test-database';

describe('TestDatabase', () => {
  describe('with PGlite', () => {
    let child: ChildProcess;
    let database: Pick<TestDatabase, 'url' | 'poolSize' | 'concurrent'>;

    beforeAll(async () => {
      child = fork(join(__dirname, 'test-database.child.cjs'));
      [database] = (await once(child, 'message')) as [typeof database];
    }, 30_000);

    const query = async (text: string) => {
      const client = new Client({ connectionString: database.url });
      await client.connect();

      return client.query(text).finally(() => client.end());
    };

    it('is an empty Postgres that any client reaches by its URL', async () => {
      expect((await query(`SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'`)).rows).toEqual([{ tables: 0 }]);

      await query('CREATE TABLE items (id int)');
      await query('INSERT INTO items VALUES (1)');

      expect((await query('SELECT id FROM items')).rows).toEqual([{ id: 1 }]);
    });

    it('asks for a pool of one connection', () => {
      expect(database).toMatchObject({ poolSize: 1, concurrent: false });
    });

    it('is gone once stopped', async () => {
      const exited = once(child, 'exit');
      child.send('stop');

      expect(await exited).toEqual([0, null]);
      await expect(query('SELECT 1')).rejects.toThrow('ECONNREFUSED');
    }, 30_000);
  });

  describe('with an external server', () => {
    const external = 'postgres://ci:pw@db.example.com:5433/main?sslmode=disable';
    let statements: { database: string | undefined; text: string }[];
    let ended: number;

    beforeEach(() => {
      statements = [];
      ended = 0;
      jest.spyOn(Client.prototype, 'connect').mockImplementation(() => Promise.resolve());
      jest.spyOn(Client.prototype, 'end').mockImplementation(() => Promise.resolve(void (ended += 1)));
      jest.spyOn(Client.prototype, 'query').mockImplementation(function (this: Client, text: unknown) {
        statements.push({ database: this.database, text: String(text) });

        return Promise.resolve();
      } as never);
    });

    afterEach(() => jest.restoreAllMocks());

    it('is a new database on that server, dropped by stop()', async () => {
      const database = await TestDatabase.start({ external });
      const name = new URL(database.url).pathname.slice(1);

      expect(name).toMatch(/^test_[0-9a-f]{12}$/);
      expect(database.url).toBe(external.replace('/main', `/${name}`));
      expect(database).toMatchObject({ poolSize: 10, concurrent: true });
      expect(statements).toEqual([{ database: 'main', text: `CREATE DATABASE "${name}"` }]);

      await database.stop();

      expect(statements.slice(1)).toEqual([{ database: 'main', text: `DROP DATABASE "${name}" WITH (FORCE)` }]);
      expect(ended).toBe(2);
    });

    it('is another database every time', async () => {
      const [first, second] = await Promise.all([TestDatabase.start({ external }), TestDatabase.start({ external })]);

      expect(first.url).not.toBe(second.url);
    });

    it('rejects when the server refuses, and closes the connection', async () => {
      jest.spyOn(Client.prototype, 'query').mockImplementation(() => Promise.reject(new Error('permission denied to create database')) as never);

      await expect(TestDatabase.start({ external })).rejects.toThrow('permission denied');
      expect(ended).toBe(1);
    });
  });
});
