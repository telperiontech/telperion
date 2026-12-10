## Redis Pub/Sub
Redis pub/sub as RxJS observables, the counterpart of `PgNotifications`. Requires `ioredis` (5) and `rxjs` (7) in your project.

```typescript
import { RedisPubSub } from '@telperion/node-utils/redis';
import { filter, map, retry } from 'rxjs';

const pubSub = new RedisPubSub(RedisPubSub.connector(process.env.REDIS_URL!));

pubSub.listen('huddle-events').pipe(
  filter(message => message !== null), // `null` first, once SUBSCRIBE is in place
  map(message => JSON.parse(message)),
  retry({ delay: 1000 }), // reconnects after the connection closed
).subscribe(event => handle(event));

await pubSub.publish('huddle-events', JSON.stringify(event));
await pubSub.close(); // on shutdown: closes the publisher connection
```

- `new RedisPubSub(connect)` takes a function that opens a new ioredis client; `RedisPubSub.connector(url, options?)` creates one
- `listen(channel)` returns an `Observable<string | null>`: `null` first, once `SUBSCRIBE` is in place, then each message. Subscribers of a channel share one `SUBSCRIBE`; late subscribers get the last value again
- The subscriber connection is opened by the first subscriber and closed after the last one leaves
- When the subscriber connection closes, every stream errors with `RedisPubSub.ConnectionClosedError` (its `cause` is the connection's last error). ioredis' own reconnect is not used for subscriptions, because messages published while it reconnects would be lost silently; retry instead, and read the state again on the new `null`. An `error` event alone does not end the streams. A failed `SUBSCRIBE` errors only its channel
- `publish(channel, message)` uses a second connection, opened on the first call and kept, with ioredis' reconnect, until `close()`

## Redis Lease Hash
Leases in one Redis hash: id → record with an expiry, e.g. who is connected to a room, kept alive while each client's stream is open and dropped by any server once its lease runs out. Requires `ioredis` (5); import it from `@telperion/node-utils/redis/redis-lease-hash` to leave `rxjs` out.

```typescript
import { Redis } from 'ioredis';
import { RedisLeaseHash } from '@telperion/node-utils/redis';

const redis = new Redis(process.env.REDIS_URL!);
const waiting = new RedisLeaseHash<{ displayName: string }>(redis, `room:${roomId}:waiting`, { lease: 12_000 });

await waiting.put(userId, { displayName });          // a fresh lease
await waiting.renew(userId);                         // while the stream is open; null once the entry is gone
await waiting.has(userId);                           // there, and its lease has not run out
const gone = await waiting.sweep();                  // [{ id, record, expiresAt }], each returned to one caller only
await waiting.remove(userId);                        // the removed entry, or null
```

- `new RedisLeaseHash<T>(client, key, { lease, ttl? })`: `lease` and `ttl` in ms. Every write renews the hash key's TTL, twice the lease by default, so an abandoned hash removes itself and expired entries are still there for a sweep
- Expiries are on the Redis clock (`TIME` inside Lua), so servers with skewed clocks agree on them
- Every operation is one Lua script, so servers never overwrite each other's changes; `sweep()` removes and returns each expired entry exactly once, however many servers sweep at the same time
- `put(id, record?)` adds or replaces an entry; `renew(id)` renews only an entry that is still there (a swept one is not brought back); `live()` lists the entries whose lease has not run out
- Entries are stored as `{"expiresAt":<ms>,...record}` with the expiry first, which the scripts change in place, so the record's bytes stay as written. Write the hash only through this class or in that format
- Instances are cheap (the scripts are hashed once, statically): make one per key

## Redis Script
A Lua script run with `EVALSHA`, and with `EVAL` when the server does not have it yet (`NOSCRIPT`, e.g. after a restart), which also loads it for the next call. `RedisScript.NOW` is a Lua prelude that sets `now` to the Redis clock in ms (with effect replication turned on where needed). Requires `ioredis` (5).

```typescript
import { RedisScript } from '@telperion/node-utils/redis';

class Jobs {
  static readonly #CLAIM = new RedisScript(`${RedisScript.NOW}
    if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) then return now end
    return false
  `);

  claim(id: string): Promise<number | null> {
    return Jobs.#CLAIM.run(this.redis, [`job:${id}`], [this.instanceId, 30_000]);
  }
}
```

- `run<T>(client, keys, args?)` takes any client with `evalsha` and `eval`, e.g. an ioredis `Redis`; Lua `false` and `nil` come back as `null`
- Keep scripts in `static` fields, so each is hashed once
