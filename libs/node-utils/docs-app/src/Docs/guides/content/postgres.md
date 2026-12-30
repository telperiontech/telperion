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
- `LISTEN` and `UNLISTEN` run one after another on the connection, never side by side, which `pg` 9 refuses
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

## Outbox Watermark
`PgOutboxWatermark` tells how far an outbox table can be read in the order of its sequence column without missing a row. A sequence value (`bigserial`, an identity column) is given when a row is inserted, not when its transaction commits, so a reader that follows the column alone can pass a row that commits later: 11 commits, the reader moves past it, then 10 commits and is never read. Requires Postgres 13 or later, and `rxjs` (7).

```typescript
import { PgOutboxWatermark } from '@telperion/node-utils/pg';
import { distinctUntilChanged, interval } from 'rxjs';

const watermark = new PgOutboxWatermark(dataSource, { table: 'outbox' }); // a TypeORM DataSource, or a pg Pool

watermark.watch(interval(1000)).pipe(distinctUntilChanged()).subscribe(settled => readUpTo(settled));
```

When it sees rows past its last mark, it notes the highest committed value and takes a transaction id after it (a **mark**). Every transaction that holds a lower value is older than that id, so once no older transaction runs any more (`pg_snapshot_xmin(pg_current_snapshot())` has passed the mark), everything up to the mark's value is **settled**: committed, or never going to be.

- `new PgOutboxWatermark(database, { table, column = 'seq' })`: `database` is anything with `query(text, values)`; `table` is a name or its parts (`['app', 'outbox']`), quoted either way
- `watch(ticks)` returns an `Observable<number>`: the settled value after each tick, one look per tick. It never moves back, and starts at 0 with each subscription, so the first rows are settled on the second look at the earliest
- A transaction id is only taken when there is something new: an idle database uses none
- Any write transaction that stays open holds the watermark back, in whichever database of the server it runs; a transaction that only reads does not
- `look(marked)`, `PgOutboxWatermark.statement(options, marked)`, and the pure fold `PgOutboxWatermark.settle(state, look)` with `PgOutboxWatermark.START` and `PgOutboxWatermark.marked(state)` are the parts, for other schedules or drivers

It holds as long as:

- **a transaction has its id before it inserts into the outbox**: one that inserted, updated, deleted or locked (`FOR UPDATE`) a row before has; a transaction that writes nothing else runs `SELECT pg_current_xact_id()` first
- **the sequence has `CACHE 1`** (the default), so its values are handed out in order across connections
- the values fit a JavaScript number (below 2^53), and the looks run on their own, not inside a longer transaction

## Outbox Relay
`PgRelay` hands the rows of an outbox table to named consumers in the order of its sequence column, each consumer with a durable cursor, and never past the watermark. It knows neither what the rows are nor what a consumer does with them. Requires `rxjs` (7).

```typescript
import { PgOutboxWatermark, PgRelay } from '@telperion/node-utils/pg';
import { interval } from 'rxjs';

const relay = new PgRelay(dataSource, {
  source: PgRelay.rows('outbox'),
  watermark: new PgOutboxWatermark(dataSource, { table: 'outbox' }),
  consumers: [{ name: 'mailer', consume: (manager, rows) => manager.query('INSERT INTO mail_queue (outbox_seq) SELECT unnest($1::bigint[])', [rows.map(row => row['seq'])]) }],
  failed: error => logger.error(error),
});

relay.run(interval(1000)).subscribe(); // until unsubscribed
```

- A consumer's place is a row of the cursor table, locked while a batch is handed over (`FOR UPDATE SKIP LOCKED`): when several instances of a service run the relay, one at a time feeds a consumer and the others skip it
- `consume(session, rows)` runs inside the transaction that moves the cursor past the rows, so what it writes with `session` is written **exactly once** per row; when it rejects, nothing is written and the rows come again. Work that can fail or take long (a request to another system) is queued there and done elsewhere, at least once
- `run(ticks)` returns a cold `Observable<number>` of batch sizes: each tick looks at the watermark, then feeds every consumer that is behind it, batch after batch (`batch`, default 200) until one comes back short. Ticks during a round are skipped. A failure goes to `failed` and the relay starts again after `restart` ms (default 5000): the stream never errors
- `advance(consumer, safe)` hands over one batch up to `safe` and resolves with its size
- `source` reads the outbox: `PgRelay.rows(table, column = 'seq')` gives the rows as the driver does (every column, `bigint` as text with `pg`); for entities, give `{ read: (session, { after, upTo, limit }) => …, seq: event => … }`, e.g. a TypeORM repository's `find`
- `database` is a TypeORM `DataSource`, or anything with `query(text, values)` and `transaction(work)` whose session has `query`; `watermark` is anything with `watch(ticks)`
- It polls rather than listens: the watermark has to look again anyway until the transactions around a row have ended, and retries need a clock

The cursor table (`cursors`, default `relay_cursor`) is the service's to create, with one row per consumer; a consumer without a row is not fed:

```sql
CREATE TABLE relay_cursor (
  consumer   text        PRIMARY KEY,
  seq        bigint      NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- a consumer that starts with the rows to come (0 instead of the subquery: with every row there is)
INSERT INTO relay_cursor (consumer, seq) SELECT 'mailer', COALESCE(max(seq), 0) FROM outbox;
```

In a NestJS service, `PgRelayModule` of [`@telperion/nest-pack/relay`](/nest-pack) runs it from bootstrap to shutdown.

## Live demo

The lab frame below is a separate document on this docs remote's origin. Its Service Worker runs a small app that calls node-utils unchanged: the request body is a predicate, and the app answers with the statement `PgPredicates` and `PgSql` make of it. No database is involved: the text and values are what `client.query` would get.

<!-- demo: sql -->
