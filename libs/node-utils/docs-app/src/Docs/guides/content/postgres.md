## Postgres Notifications
Postgres `LISTEN` as RxJS observables, over one dedicated connection. Requires `pg` (8) and `rxjs` (7) in your project.

```typescript
import { PgNotifications } from '@telperion/node-utils/pg';
import { exhaustMap, retry } from 'rxjs';

const notifications = new PgNotifications(PgNotifications.connector(process.env.DATABASE_URL!, { ssl: false }));

notifications.listen('orders').pipe(
  exhaustMap(() => readNewOrders()), // on `null`, and after each notification
  retry({ delay: 1000 }), // reconnects after connection errors
).subscribe(orders => send(orders));
```

- `new PgNotifications(connect)` takes a function that opens a new, connected `pg.Client`. Use a dedicated client, not one from a pool: `LISTEN` belongs to a session. `PgNotifications.connector(connectionString, options?)` creates one (`options` are other `pg.Client` options, e.g. `ssl`)
- `listen(channel)` returns an `Observable<string | null>`: `null` first, once `LISTEN` is in place, then each notification's payload (`''` without one)
- The connection is opened by the first subscriber and closed after the last one leaves. Each channel is `LISTEN`ed while it has subscribers and `UNLISTEN`ed after; subscribers of a channel share one `LISTEN`
- Late subscribers get the channel's last value again
- A connection error, or the connection ending (`PgNotifications.ConnectionEndedError`), errors every stream; the next subscriber opens a new connection. A failed `LISTEN` errors only its channel
- Channel names are quoted, so they are case-sensitive and may contain any character. Postgres truncates them to 63 bytes: use shorter names

**Reading without gaps**: read the current state when `null` arrives. Everything committed before it is in the database, and everything committed after it will be notified. Postgres delivers notifications only after commit and may fold identical ones together, so treat a notification as "something changed, read on", not as the change itself.

## Live Query
`notifications.liveQuery(channel, read, { retryDelay? })` keeps the result of `read` live: it reads once `LISTEN` is in place, then again after each notification of the channel. Use it for state every instance of an app keeps in memory, e.g. settings an admin changes.

```typescript
const settings$ = notifications.liveQuery('settings', () => settingsRepository.findOneBy({ id: 1 }));

// where settings are saved, in the same transaction:
const { text, values } = PgNotifications.notification('settings');
await manager.query(text, values); // or client.query(PgNotifications.notification('settings')) with pg
```

- `read(payload)` gets the notification's payload (`null` for the first read) and returns a promise or an observable; a newer notification cancels a read in flight
- When the connection or a read fails, it listens and reads again after `retryDelay` ms (default 1000); the stream does not error
- Subscribers share one read per notification and get the last result at once; it stops listening after the last one leaves
- `PgNotifications.notification(channel, payload = '')` is the `pg_notify` statement (`PgStatement`, see below). Run it in the transaction that makes the change: Postgres delivers it after commit, and not at all after a rollback

## Advisory Locks
Transaction-level advisory locks (`pg_advisory_xact_lock`) on string keys, for changes that check something and then write, e.g. "add a member unless the organization reached its limit": while one transaction holds the organization's lock, a second request at the same moment waits instead of passing the same check. Requires `rxjs` (7) for `transaction`.

```typescript
import { PgAdvisoryLocks } from '@telperion/node-utils/pg';

// TypeORM: a DataSource or an EntityManager
PgAdvisoryLocks.transaction(dataSource, [`organization:${organizationId}`], manager =>
  manager.query('INSERT INTO members (…) SELECT … WHERE (SELECT count(*) FROM members WHERE …) < $3 RETURNING *', [/* … */]),
).subscribe(rows => …);

// pg: first statement of a transaction you opened
await client.query(PgAdvisoryLocks.statement([`organization:${organizationId}`]));
```

- `PgAdvisoryLocks.transaction(database, keys, work, { isolationLevel? })` returns a cold `Observable`: each subscription opens a transaction, takes the locks, runs `work(session)` (a promise or an observable) and commits with its last value; it rolls back when `work` errors. `database` is a TypeORM `DataSource` or `EntityManager`, or anything with `transaction(isolationLevel, work)` whose session has `query(text, values)`. The isolation level is `'READ COMMITTED'` by default
- `PgAdvisoryLocks.statement(keys)` is the locking statement alone, for other drivers
- Keys are hashed to 64-bit lock ids (`hashtextextended(key, 0)`); prefix them (`organization:<id>`) so unrelated keys don't share a lock by accident
- A call's locks are taken in one query, distinct and sorted, so two calls that share keys never deadlock. They are released when the transaction ends

`PgStatement` is `{ text, values }`, the shape of `pg`'s `QueryConfig`: pass it to `client.query` as it is, or as `manager.query(text, values)` in TypeORM.

## Postgres Errors

`PgErrors` turns Postgres errors into the errors of your domain. It reads the SQLSTATE (`code`) and fields (`constraint`, `detail`, `table`) of a `pg` error, also when an ORM wrapped it (TypeORM's `QueryFailedError.driverError`, or `cause`), without depending on either. `uniqueViolation(toError)` and `rethrow({ [code]: toError })` make handlers for `catchError` or `Promise.catch` that rethrow matching errors as yours and every other error as it is.

```typescript
import { PgErrors } from '@telperion/node-utils/pg';
import { catchError, defer } from 'rxjs';

defer(() => organizations.insert({ slug })).pipe(
  catchError(PgErrors.uniqueViolation(() => new ConflictException('The slug is taken'))),
);

repository.save(member).catch(PgErrors.rethrow({
  [PgErrors.UNIQUE_VIOLATION]: ({ constraint }) => new ConflictException(`Taken: ${constraint}`),
  [PgErrors.FOREIGN_KEY_VIOLATION]: () => new NotFoundException('No such user'),
}));

PgErrors.code(error); // '23505', or undefined for errors not from Postgres
```

## Predicates
`PgPredicates` compiles predicates of `@telperion/js-utils/predicate` to a Postgres condition over `jsonb` values, so the database filters rows the way `Predicates.test` filters records. Both answer the same conformance table (`@telperion/js-utils/predicate/conformance`), which this package runs against a real Postgres: lists match when any item does, empty values are never `in`, comparisons never cross types, strings compare by code unit (`COLLATE "C"`), and a missing value never makes a rule `NULL`, so `not` stays the opposite. Field names and arguments are parameters.

```typescript
import { PgPredicates, PgSql } from '@telperion/node-utils/pg';

const where = new PgPredicates().compile(predicate, { column: PgPredicates.jsonb('item.values') });
const { text, values } = PgSql.sql`SELECT id FROM item WHERE project_id = ${projectId} AND ${where}`.statement();

await client.query(text, values); // TypeORM: manager.query(text, values)

// Operators and emptiness of your own, twins of the ones given to Predicates
const checked: PgPredicates.Operator = (value, arg) => PgSql.sql`(${value} IS NOT DISTINCT FROM 'true'::jsonb) = ${arg}::boolean`;
new PgPredicates({ ops: { ...PgPredicates.CORE, checked }, empty: value => PgSql.sql`${PgPredicates.empty(value)} OR ${value} = 'false'::jsonb` });
```

- `compile(predicate, { column })` returns a `PgSql` fragment; `column(field)` gives the field's `jsonb` value (SQL `NULL` when missing), and `PgPredicates.jsonb(column)` reads it as a key of a `jsonb` column
- `PgPredicates.CORE` are the twins of `Predicates.CORE`; `PgPredicates.REGEX` is opt-in (Postgres patterns differ from JavaScript ones in places)
- Check predicates of unknown origin with `Predicates.check` first: the compiler trusts its input

## SQL Fragments
`PgSql.sql` is a template tag for SQL with parameters: interpolated values become parameters, interpolated fragments are embedded with their own, so fragments compose without counting `$n`. `statement(first?)` numbers them into a `PgStatement`.

```typescript
import { PgSql } from '@telperion/node-utils/pg';

const { sql, raw, join } = PgSql;
const owner = sql`owner_id = ${ownerId}`;

sql`SELECT * FROM ${raw('task')} WHERE ${join([owner, sql`status = ANY(${['open', 'review']})`], ' AND ')}`.statement();
// { text: 'SELECT * FROM task WHERE owner_id = $1 AND status = ANY($2)', values: [ownerId, ['open', 'review']] }
```

`raw(text)` is SQL text as it is: never pass text from users.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a small app that calls node-utils unchanged: the request body is a predicate, and the app answers with the statement `PgPredicates` and `PgSql` make of it. No database is involved: the text and values are what `client.query` would get.

<!-- demo: sql -->
