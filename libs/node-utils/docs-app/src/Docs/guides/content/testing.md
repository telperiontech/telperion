## HTTP Session
`fetch` with a cookie jar per host and no automatic redirects, for end-to-end tests of HTTP flows: follow redirects (e.g. the hops of an OAuth login) one by one and look at each response.

```typescript
import { HttpSession } from '@telperion/node-utils/testing/http';

const http = new HttpSession();
const login = await http.postJson(`${idp}/login`, { email, password }, { 'x-csrf-token': csrf });

expect(login.status).toBe(302);
await http.request(new URL(login.headers.get('location')!, idp));
expect(http.hasCookie(app, 'session')).toBe(true);
```

- `request(url, init?)`: `fetch` with the cookies stored for the URL's host (replacing a `cookie` header in `init`) and `redirect: 'manual'`; stores the cookies the response sets
- `postJson(url, body, headers?)`: POSTs `body` as JSON
- `cookie(url, name)` and `hasCookie(url, name)`: the cookies stored for the URL's host

For the JSON of an answer, or an error that holds what the server said, wrap the call in `jsonOf` of `@telperion/js-utils/fetch`: `await jsonOf<Item>(http.request(url), { status: 201 })`.

Cookies are kept per host, port included (browsers share them across ports). `Path`, `Domain`, `Secure`, `HttpOnly` and `SameSite` are ignored. A cookie is removed when a response sets it empty, with `Max-Age` 0 or less, or with an `Expires` in the past (`Max-Age` wins over `Expires`).

## Chrome Session
A headless Chrome with one page, for end-to-end tests: it records what goes wrong in the page, knows when the page has settled, keeps the files it saves, and leaves a screenshot of a test that failed. Requires `puppeteer-core` (26) and `rxjs` (7), and an installed Chrome.

```typescript
import { ChromeSession } from '@telperion/node-utils/testing/browser';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

describe('the board', () => {
  const chrome = ChromeSession.use({
    hooks: { beforeAll, afterAll, beforeEach },
    output: 'e2e/output', // screenshots of failed tests; add it to .gitignore
    ignore: ({ status }) => status === 401, // expected in this product
  });

  it('opens', async () => {
    await chrome().goto(`${origin}/board`); // waits until the page has settled

    expect(chrome().problems).toEqual([]);
  });
});
```

- `ChromeSession.use(options)`: a Chrome for the tests of the calling `describe`. `hooks` are Vitest's own functions, so the library imports no test framework. `args` adds command-line switches (e.g. `--accept-lang=en`), `chromePath` names the Chrome to start (by default `CHROME_PATH`, else the installed one)
- `problems`: uncaught errors, console errors, failed requests and answers of 400 or more, a line each. `ignore` gets each one as `{ kind, message, url?, status? }` and leaves out what the product expects. Requests the page cut off itself and a missing `favicon.ico` never count
- `goto(url)`, `reload()` and `settled(limit?)` wait until no request has waited for its answer for half a second. An open stream (server-sent events) has its answer and does not count, unlike in Puppeteer's `networkidle0`, which never comes on such a page. When the time is up, the error lists the requests still waiting
- `downloaded(ending, limit?)`: the path of a file the page saved, once it is whole
- `page` and `browser`: Puppeteer's own, to drive the page with
- `ChromeSession.launch(options?)`, `report(test, folder)` and `close()`: the same by hand, for other test frameworks

`PageProblems` records the problems of pages and workers you open yourself: `new PageProblems({ ignore }).watch(page)`, then read `list`.

## Event Stream
Reads a `text/event-stream` response as its events arrive, for end-to-end tests of live APIs. Unlike `EventSource`, it sends any headers (e.g. `Authorization`) and does not reconnect (for a client that does, see [`@telperion/sse`](/sse)). Requires `rxjs` (7) and `@telperion/sse` (1), whose parser it uses.

```typescript
import { EventStream } from '@telperion/node-utils/testing/http';

const stream = await EventStream.open(`${api}/events`, {
  headers: { authorization: `Bearer ${token}` },
  ignore: event => event.type === 'ping', // keep-alive events
});

expect(stream.response.status).toBe(200);
await createItem();

const [created] = await stream.next(1); // { id, type, data }
expect(JSON.parse(created.data)).toMatchObject({ type: 'item.created' });

await stream.close();
```

- `EventStream.open(url, options?)`: sends the request (`options` are `fetch` options, `accept: text/event-stream` is added) and starts reading; check `response.status` before waiting
- `next(count, timeout = 15000)`: the first `count` events of the stream, counted from its start, as soon as they have arrived. Rejects when the time is up (`Got 1 of 2 events in 15000 ms`) or the stream ends first
- `events$`: every event from the start, then each new one, as an observable
- `close()`: aborts the request; resolves once reading has stopped

Waiting needs no test framework and does not poll. Events are parsed as the SSE standard says (by `EventStreamParser` of `@telperion/sse`): `event` (default `'message'`), multi-line `data`, and `id`, the last event ID, which carries over to later events (`''` before the first one) as in `EventSource`; comments (`: keep-alive`) and blocks without `data` are skipped, and any line ending is accepted.

## Webhook Receiver
A webhook endpoint on this machine (`http://127.0.0.1:<port>/hook`) for the system under test to deliver to: it keeps every request and answers 204, or the statuses you queue first. Requires `rxjs` (7).

```typescript
import { WebhookReceiver } from '@telperion/node-utils/testing/webhooks';

const receiver = await WebhookReceiver.listen<{ type: string }>();
const { secret } = await createWebhook({ url: receiver.url });

receiver.answer(500); // the first delivery fails, the retry gets 204
await createOrder();

const [failed, retried] = await receiver.received(2, { where: request => request.data.type === 'order.created' });

expect(retried.verify(secret).id).toBe(failed.headers['webhook-id']);
await receiver.close();
```

- `WebhookReceiver.listen<T>({ path = '/hook', status = 204 })`: starts on a free port of `127.0.0.1`; `T` is what the bodies hold. Requests of any method and path are kept and answered
- `answer(...statuses)`: queues statuses for the next requests, first in first out; afterwards requests get the default again
- `received(count, { where?, timeout = 30000 })`: the requests so far (those `where` keeps), as soon as there are at least `count`; `received(0)` answers at once with what has arrived. Rejects when the time is up (`Got 1 of 2 webhooks in 30000 ms`) or the receiver closes first
- `requests$`: every request so far, again after each new one, as an observable
- A request (`ReceivedWebhook<T>`) has `method`, `path`, `headers`, the raw `body`, `data` (the body parsed as JSON) and `verify(secrets, { tolerance?, now? })`, which checks its Standard Webhooks signature with `verifyWebhook` and throws a `WebhookVerificationError` when it does not hold
- `close()`: closes the connections and the port

Waiting needs no test framework and does not poll. The sender must be allowed to reach loopback addresses: one that refuses private addresses (see [Network](/node-utils)) needs that turned off for the test.

## OIDC Provider
An OpenID Connect provider on this machine (`http://localhost:<port>`) for the system under test to sign people in with: discovery, JWKS, the authorization code flow, refresh, revocation and sign-out. Requires `jose` (6).

```typescript
import { TestOidcProvider } from '@telperion/node-utils/testing/oidc';

const provider = await TestOidcProvider.listen({ clientId: 'my-app', clientSecret: 'only-for-tests', redirectUri: `${api}/auth/callback` });
const ada = provider.account({ name: 'Ada' });

const login = await http.request(`${api}/auth/login`);
await http.request(provider.approve(login.headers.get('location')!, ada)); // Ada is signed in, without a browser

provider.account({ ...ada, name: 'Ada Lovelace' }); // the next refresh tells the new name
provider.forget(ada); // the next refresh is refused with invalid_grant
provider.available = false; // an outage: 503 to every request
await provider.close();
```

- `TestOidcProvider.listen({ clientId, clientSecret, redirectUri, postLogoutRedirectUris?, accounts?, port?, host = '127.0.0.1' })`: starts on a free port, or on `port`. `issuer` is `http://localhost:<port>`, also with another `host` (`0.0.0.0` in a container)
- `account(values?)`: adds an account (`subject`, `name`, `email`, `emailVerified`, `picture`) and makes up what you leave out; one with the same `subject` replaces it. `null` leaves a claim out
- `approve(authorizationUrl, account)` and `decline(authorizationUrl)`: where the browser goes next, the client's callback with a `code` or with `error=access_denied`. Both throw when the URL names another client or redirect URI
- `forget(account)`: its refresh tokens are refused, as when the account is deleted or signed out everywhere
- `available`: `false` answers every request with 503. `refusesSignOut`: `true` ends a sign-out on a page of the provider
- `refreshes`, `revoked` and `signOuts`: how many refresh tokens were exchanged, the tokens the client revoked, and where sign-outs went back to

It checks what a strict provider checks: the client id and secret (`client_secret_basic` or `client_secret_post`), the redirect URI, and the PKCE verifier (`S256`) when the request had a challenge. Codes and refresh tokens work once, and every refresh gives the next token. A browser that opens the authorization URL gets a page to pick an account from, so it also serves local development. Anyone signs in as anyone: never use it in production.

## Postgres Database
An empty Postgres database for the tests of one spec, reached by its URL like any other, so the code under test connects with its own driver, pool and migrations.

```typescript
import { TestDatabase } from '@telperion/node-utils/testing/pg';

const database = await TestDatabase.start({ external: process.env.TEST_DATABASE_URL });

const app = await startApi({ DATABASE_URL: database.url, DATABASE_POOL_SIZE: String(database.poolSize) });
// … requests …
await app.close();
await database.stop();
```

- By default it is [PGlite](https://pglite.dev), Postgres in WebAssembly, on a free port of `127.0.0.1`: no Docker, no server. Requires `@electric-sql/pglite` and `@electric-sql/pglite-socket`. It runs one session, so its clients must use a pool of one connection
- With `external`, the URL of a real Postgres server (13 or later), it is a new database there named `test_<random>`, which `stop()` drops along with the connections still open to it. Requires `pg`, and `CREATEDB` for the URL's user. The database in the URL is only connected to, never changed. An empty or missing `external` starts PGlite, so one environment variable set in CI chooses
- `url`: the connection URL. `poolSize`: how many connections the code under test may open, 1 for PGlite and 10 for an external server
- `concurrent`: whether requests run at the same time, only on an external server: skip the tests of races without it
- `stop()`: ends the database and what is in it. Close the app's connections first

PGlite loads its files with a dynamic `import()`, which Jest only allows under `node --experimental-vm-modules`; Vitest needs nothing.

## Free Port
A TCP port of this machine that nobody listens on right now, on IPv4 and IPv6: for a server that must be told its port before it starts, or whose address others need first.

```typescript
import { freePort } from '@telperion/node-utils/testing/pg';

const port = await freePort();
const api = spawn('node', ['dist/main.js'], { env: { ...process.env, PORT: String(port) } });
```

The port is free when it is found, not reserved. A server that can listen on port `0` needs no free port.

## Postgres Overlaps
Finds queries sent on a Postgres connection that is still running another one, e.g. a `Promise.all` inside a transaction. `pg` 8 puts them into a queue, so nothing runs faster and the mistake goes unseen; `pg` 9 refuses them. `pg` itself warns once per process, without the place.

```typescript
import { Client } from 'pg';
import { PgOverlaps } from '@telperion/node-utils/testing/pg';

const overlaps = PgOverlaps.watch(Client);

afterEach(() => overlaps.expectNone());
afterAll(() => overlaps.stop());
```

`expectNone()` throws with each statement and the first place in your own code that sent it, and starts over. The guard watches every connection of the class, also those of a pool or an ORM such as TypeORM, and changes nothing about what a query does. It counts queries that answer with a promise, not those with a callback, streams or cursors.

## Memory Mail Transport
A nodemailer transport that keeps every mail in memory instead of sending it: no network, no SMTP server.

```typescript
import { MemoryMailTransport } from '@telperion/node-utils/testing/mail';
import { createTransport } from 'nodemailer';

const mails = new MemoryMailTransport();
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(MAIL_TRANSPORT).useValue(createTransport(mails))
  .compile();

// … invite someone …
expect(mails.sent.at(-1)).toMatchObject({ to: 'carol@example.com', subject: 'Invitation' });
```

- `sent` holds every mail in order, as the options given to `sendMail` (the transporter's defaults merged in)
- `sendMail` resolves with the mail's `envelope` and `messageId`, like an SMTP transport
- With `MailSender` of `@telperion/node-utils/mail`: `new MailSender({ transport: mails, from: 'app@example.com' })`
- It does not import `nodemailer`. `sent` is typed with the common fields (`from`, `to`, `cc`, `bcc`, `subject`, `text`, `html`); use `new MemoryMailTransport<SendMailOptions>()` for all of them

## TypeORM Memory Repository
Just enough of a TypeORM `Repository` for unit tests, keeping rows in an array. Requires `typeorm` (0.3 or 1.x) in your project.

```typescript
import { IsNull, MoreThan } from 'typeorm';
import { MemoryRepository } from '@telperion/node-utils/testing/typeorm';

const users = new MemoryRepository<User>({
  name: 'User', // used in EntityNotFoundError messages
  createDateColumn: 'createdAt', // filled on insert, like @CreateDateColumn()
  updateDateColumn: 'updatedAt', // set on save and update, like @UpdateDateColumn()
});
const service = new UserService(users.asRepository());

await users.save([
  users.create({ email: 'a@example.com', age: 30, deletedAt: null }),
  users.create({ email: 'b@example.com', age: 20, deletedAt: new Date() }),
]);

await users.findBy({ deletedAt: IsNull(), age: MoreThan(25) });
expect(users.rows).toHaveLength(2);
```

Options: `primaryKey` (default `'id'`), `generateId` (default `randomUUID`), `name`, `createDateColumn`, `updateDateColumn` (no date columns are set unless configured).

Methods: `create`, `save`, `insert`, `upsert` (one entity or an array), `find`, `findBy`, `findOne`, `findOneBy`, `findOneOrFail`, `findOneByOrFail` (throw TypeORM's `EntityNotFoundError`), `findAndCount`, `count`, `countBy`, `exists`, `existsBy`, `update`, `delete` (criteria may be `where` conditions or primary key values), `remove`, `clear`.

Queries:
- `where` as an object, or an array of objects (OR)
- operators: `IsNull`, `Not`, `Equal`, `In`, `Any`, `LessThan`, `LessThanOrEqual`, `MoreThan`, `MoreThanOrEqual`, `Between`, `Like`, `ILike`, `And`, `Or`
- `Like` is case-sensitive (as in PostgreSQL), `ILike` is not; comparisons with `NULL` columns are false, as in SQL
- `order` with several keys, `ASC`/`DESC`/`1`/`-1` and `{ direction, nulls }` (nulls last ascending, first descending by default)
- `skip` and `take`

Anything else throws `MemoryRepository.UnsupportedQueryError` with a clear message: `Raw()`, array and JSON operators, relations in `where` or `order`, and `null`/`undefined` as a condition value (use `IsNull()`, as TypeORM 1.x requires by default). `update` and `delete` reject empty criteria, like TypeORM.

Writing:
- `insert` refuses a primary key that exists already with TypeORM's `QueryFailedError` and the SQLSTATE `23505`, and then adds nothing
- `upsert(entities, conflictPaths)` updates the row whose `conflictPaths` equal the entity's, else adds the entity. An update sets the properties the entity has a value for and the update date. Two entities for one row are refused, as Postgres does (`21000`)
- The primary key is the only constraint the repository knows. Test code that relies on a unique index (`orIgnore()`, a unique violation that becomes a 409) with a [Postgres database](#postgres-database)

Rows are the entity objects themselves: `save` and `insert` store and fill in the object they receive (as TypeORM does), and finds return the stored objects.

## TypeORM Memory Data Source
Just enough of a TypeORM `DataSource` for unit tests of code that uses transactions: a `MemoryRepository` per registered entity, with `getRepository`, `manager` and `transaction`.

```typescript
import { MemoryDataSource } from '@telperion/node-utils/testing/typeorm';

const db = new MemoryDataSource();
const projects = db.register(Project, { createDateColumn: 'createdAt' }); // MemoryRepository options
const members = db.register(Member);
const service = new ProjectService(db.asDataSource());

await expect(service.createWithMembers({ name: 'Apollo', members: ['invalid'] })).rejects.toThrow();

expect(projects.rows).toEqual([]); // the failed transaction was rolled back
```

- `register(entity, options?)` adds a `MemoryRepository` for the entity and returns it, for seeding and assertions
- `repository(entity)` returns that `MemoryRepository`; `getRepository(entity)` returns it as TypeORM's `Repository`. Both throw TypeORM's `EntityMetadataNotFoundError` for entities that are not registered
- `manager` is an `EntityManager` with `getRepository`, `transaction`, `insert` and `upsert`; transaction work receives it
- `transaction(work)` and `transaction(isolationLevel, work)`: when `work` throws or rejects, every registered repository gets back its rows from before the transaction, and the error is rethrown. Nested transactions roll back on their own
- `asDataSource()` casts to the `DataSource` type the code under test injects

Not supported:
- isolation: the isolation level is accepted and ignored, and other calls see a transaction's changes at once
- locks: `lock` in find options is ignored
- column defaults: only what `MemoryRepository` options configure (primary key, create and update dates) is filled in
- `relations`: repositories are independent, nothing is joined or cascaded

`find` returns the stored objects and `update` changes them in place, so read the values you need (e.g. the old value for an audit entry) before calling `update`. After a rollback the repositories hold copies of the earlier rows: find rows again instead of reusing references.

## Static Site
A built static site (e.g. the `browser` folder of a prerendered Angular app) served on a free port of `127.0.0.1`, for end-to-end tests of the build itself. It answers the way nginx does with `try_files $uri $uri/index.html =404` and `error_page 404 /404/index.html`: a path is its file, else its prerendered `index.html`, else the 404 page with status 404.

```typescript
import { StaticSite } from '@telperion/node-utils/testing/static-site';

const site = await StaticSite.serve('dist/apps/site/browser');

await page.goto(site.url('/pricing')); // dist/apps/site/browser/pricing/index.html
expect((await fetch(site.url('/missing'))).status).toBe(404); // 404/index.html
await site.close();
```

`headers` sends the response headers the real server would, e.g. a Content-Security-Policy that differs by path:

```typescript
const site = await StaticSite.serve('dist/apps/site/browser', {
  headers: path => ({ 'content-security-policy': path === '/checkout' ? checkoutPolicy : defaultPolicy }),
});
```

- `StaticSite.serve(root, { notFound = '404/index.html', types?, headers? })`: starts on a free port of `127.0.0.1`. `notFound` is relative to the root; without that file, a plain `Not Found`. `types` adds or overrides content types by extension (`{ '.md': 'text/markdown' }`)
- `headers`: response headers by name, or a function that returns them for a path. The function gets the requested path: decoded, without the query, `..` and repeated slashes resolved, a trailing slash kept (`/pricing`, not the `/pricing/index.html` it finds; nginx's `$uri` is the found file by then). The 404 page gets the headers of the path that was asked for, a 400 gets none. They may override `content-type`, not `content-length`. When the function throws, the answer is a 500 with the message
- `origin` (`http://127.0.0.1:<port>`), `root` (the served folder, absolute) and `url(path = '/')`, the absolute URL of a path
- `close()`: closes the connections and the port

Content types are set for HTML, JavaScript, CSS, JSON, source maps, web manifests, XML, text, images (SVG, PNG, JPEG, GIF, WebP, AVIF, ICO), fonts (WOFF, WOFF2) and WebAssembly; other files are `application/octet-stream`. The query string is ignored, files are read on every request (a rebuild needs no restart), every method is answered alike, paths outside the root (`/..%2F..%2Fsecret`) are not served, and a path that is not valid percent-encoding gets 400.

## Dev Containers

`DevContainers` is the environment of this checkout, for end-to-end tests and scripts of a project that runs in [dev-containers](https://github.com/telperiontech/telperion/tree/main/apps/dev-containers) 0.5 or later: its addresses, its containers, and commands in them. Container names and ports differ from checkout to checkout; with this none of them is written down in the project.

```typescript
import { DevContainers } from '@telperion/node-utils/dev-containers';

const dev = DevContainers.read('.workspace/dev.mjs'); // the project's bootstrap file

await page.goto(dev.url('web')); // https://pc.alice.dev.shop.example.com, or http://localhost:4000
const count = dev.exec('postgres', ['psql', '-U', 'admin', '-d', 'shop', '-tAc', 'SELECT count(*) FROM orders']);
```

- `DevContainers.read(bootstrap)`: asks the project's CLI once (`info`), which takes about a second. A checkout without an environment throws with what the CLI says
- `info`: what it said, typed: `slot`, `endpoints`, `apps`, `services`, `composeProjects`, …
- `url(name)`: the address of an app or service, or of a further subdomain of one
- `container(name)`: the name of its running container. It is kept, as a container has the same name after a restart; one that did not run yet is looked up again
- `exec(name, [program, ...args], { env?, input?, timeout? })`: runs a command there with `docker exec`, without the CLI, and returns its trimmed stdout. `env` does not show on the command line. No shell takes part

Failures are a `DevContainersError` with `exitCode`, `stdout` and `stderr`. The message has the program and its stderr, not the arguments.

Everything is synchronous, so that addresses can be constants of a test's module. For a command that streams its output, or must not block, give `container` to `runProcess` or `spawnLines`:

```typescript
await runProcess('docker', ['exec', dev.container('api'), 'node', 'dist/cli.js', 'migrate']);
```
