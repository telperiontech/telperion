import { RedisScript, type RedisScriptClient } from './redis-script';

/**
 * An entry of a {@link RedisLeaseHash}: its id, its record and when its lease runs out (Redis clock, ms since epoch)
 */
export interface LeaseEntry<T extends object> {
  id: string;
  record: T;
  expiresAt: number;
}

/**
 * Options of a {@link RedisLeaseHash}
 */
export interface RedisLeaseHashOptions {
  /** How long a lease lasts after it was put or renewed, in ms */
  lease: number;
  /**
   * How long the hash key lives after its last write, in ms. Defaults to twice the lease, so entries whose lease ran
   * out are still there for a {@link RedisLeaseHash.sweep} to return them.
   */
  ttl?: number;
}

/**
 * Leases in one Redis hash: id → record with an expiry, e.g. who is connected to a room, kept alive while each
 * client's stream is open, and dropped by any server once its lease runs out.
 *
 * - Expiries are on the Redis clock (`TIME` inside Lua), so servers with skewed clocks agree on them.
 * - Every operation is one Lua script ({@link RedisScript}: `EVALSHA`, `EVAL` when missing), so servers never
 *   overwrite each other's changes. {@link sweep} removes and returns each expired entry exactly once, to one caller,
 *   however many servers sweep at the same time: that caller announces the departure.
 * - Every write renews the hash key's TTL ({@link RedisLeaseHashOptions.ttl}), so an abandoned hash removes itself.
 * - An entry is stored as JSON with its expiry first, `{"expiresAt":<ms>,...record}`; the scripts change the expiry
 *   in place and leave the record's bytes as they were written. An entry without data is `{"expiresAt":<ms>}`.
 *   Write the hash only through this class (or in that format), so the scripts can read the expiry.
 *
 * Instances are cheap (the scripts are hashed once, statically): make one per key, e.g. per room.
 *
 * ```typescript
 * import { Redis } from 'ioredis';
 * import { RedisLeaseHash } from '@telperion/node-utils/redis';
 *
 * const waiting = new RedisLeaseHash<{ displayName: string }>(new Redis(url), `room:${roomId}:waiting`, { lease: 12_000 });
 *
 * await waiting.put(userId, { displayName });   // joins, with a fresh lease
 * await waiting.renew(userId);                  // while their stream is open; null once they are gone
 * const gone = await waiting.sweep();           // expired entries, each returned to one caller only
 * ```
 *
 * Requires `ioredis` in your project.
 */
export class RedisLeaseHash<T extends object = Record<string, never>> {
  /** ARGV: id, record JSON starting with `{"expiresAt":0`, lease (ms), ttl (ms). Returns the entry as stored. */
  static readonly #PUT = new RedisScript(`${RedisScript.NOW}
    local entry = string.gsub(ARGV[2], '^{"expiresAt":%-?%d+', '{"expiresAt":' .. (now + tonumber(ARGV[3])), 1)
    redis.call('HSET', KEYS[1], ARGV[1], entry)
    redis.call('PEXPIRE', KEYS[1], ARGV[4])
    return entry
  `);

  /** ARGV: id, lease (ms), ttl (ms). Renews an entry that is still there; returns it as stored, or false. */
  static readonly #RENEW = new RedisScript(`${RedisScript.NOW}
    local stored = redis.call('HGET', KEYS[1], ARGV[1])
    if not stored then return false end
    local entry = string.gsub(stored, '^{"expiresAt":%-?%d+', '{"expiresAt":' .. (now + tonumber(ARGV[2])), 1)
    redis.call('HSET', KEYS[1], ARGV[1], entry)
    redis.call('PEXPIRE', KEYS[1], ARGV[3])
    return entry
  `);

  /** Removes the entries whose lease ran out; returns { id, entry, id, entry... }. */
  static readonly #SWEEP = new RedisScript(`${RedisScript.NOW}
    local expired = {}
    local entries = redis.call('HGETALL', KEYS[1])
    for i = 1, #entries, 2 do
      if tonumber(string.match(entries[i + 1], '^{"expiresAt":(%-?%d+)')) < now then
        redis.call('HDEL', KEYS[1], entries[i])
        table.insert(expired, entries[i])
        table.insert(expired, entries[i + 1])
      end
    end
    return expired
  `);

  /** The entries whose lease has not run out; returns { id, entry, id, entry... }. */
  static readonly #LIVE = new RedisScript(`${RedisScript.NOW}
    local live = {}
    local entries = redis.call('HGETALL', KEYS[1])
    for i = 1, #entries, 2 do
      if tonumber(string.match(entries[i + 1], '^{"expiresAt":(%-?%d+)')) >= now then
        table.insert(live, entries[i])
        table.insert(live, entries[i + 1])
      end
    end
    return live
  `);

  /** ARGV: id. 1 when the entry is there and its lease has not run out, else 0. */
  static readonly #HAS = new RedisScript(`${RedisScript.NOW}
    local stored = redis.call('HGET', KEYS[1], ARGV[1])
    if stored and tonumber(string.match(stored, '^{"expiresAt":(%-?%d+)')) >= now then return 1 end
    return 0
  `);

  /** ARGV: id. Removes an entry; returns it as stored, or false. */
  static readonly #REMOVE = new RedisScript(`
    local stored = redis.call('HGET', KEYS[1], ARGV[1])
    if stored then redis.call('HDEL', KEYS[1], ARGV[1]) end
    return stored
  `);

  readonly #lease: number;
  readonly #ttl: number;

  /**
   * @param client The connection the scripts run on
   * @param key The hash key
   * @param options The lease and the key's TTL
   */
  constructor(
    private readonly client: RedisScriptClient,
    readonly key: string,
    { lease, ttl = lease * 2 }: RedisLeaseHashOptions,
  ) {
    this.#lease = lease;
    this.#ttl = ttl;
  }

  /**
   * Adds or replaces an entry with a fresh lease
   *
   * @param id The entry's id
   * @param record Its data; an `expiresAt` property in it is replaced by the lease
   * @returns The entry as stored
   */
  put(id: string, ...[record = {} as T]: {} extends T ? [record?: T] : [record: T]): Promise<LeaseEntry<T>> {
    return this.#run<string>(RedisLeaseHash.#PUT, [id, RedisLeaseHash.#encode(record), this.#lease, this.#ttl])
      .then(stored => RedisLeaseHash.#entry<T>(id, stored));
  }

  /**
   * Renews the lease of an entry that is still there; an entry already swept or removed is not brought back
   *
   * @param id The entry's id
   * @returns The renewed entry, or `null` when there is none
   */
  renew(id: string): Promise<LeaseEntry<T> | null> {
    return this.#run<string | null>(RedisLeaseHash.#RENEW, [id, this.#lease, this.#ttl])
      .then(stored => RedisLeaseHash.#entries<T>([id, stored])[0] ?? null);
  }

  /**
   * Removes the entries whose lease ran out and returns them. Each is returned to exactly one caller, even when
   * several servers sweep at once.
   */
  sweep(): Promise<LeaseEntry<T>[]> {
    return this.#run<(string | null)[]>(RedisLeaseHash.#SWEEP, []).then(flat => RedisLeaseHash.#entries<T>(flat));
  }

  /**
   * Removes an entry, whether its lease ran out or not
   *
   * @param id The entry's id
   * @returns The removed entry, or `null` when there was none (so only one caller gets it)
   */
  remove(id: string): Promise<LeaseEntry<T> | null> {
    return this.#run<string | null>(RedisLeaseHash.#REMOVE, [id])
      .then(stored => RedisLeaseHash.#entries<T>([id, stored])[0] ?? null);
  }

  /**
   * Whether the entry is there and its lease has not run out
   *
   * @param id The entry's id
   */
  has(id: string): Promise<boolean> {
    return this.#run<number>(RedisLeaseHash.#HAS, [id]).then(live => live === 1);
  }

  /**
   * The entries whose lease has not run out. Entries that ran out but were not swept yet are left out.
   */
  live(): Promise<LeaseEntry<T>[]> {
    return this.#run<(string | null)[]>(RedisLeaseHash.#LIVE, []).then(flat => RedisLeaseHash.#entries<T>(flat));
  }

  #run<R>(script: RedisScript, args: (string | number)[]): Promise<R> {
    return script.run<R>(this.client, [this.key], args);
  }

  /**
   * The record as JSON with `expiresAt` as its first property (the scripts set it): the first property of an object
   * literal keeps its position when a later spread or property sets it again
   */
  static #encode(record: object): string {
    return JSON.stringify(Object.assign({ expiresAt: 0 }, record, { expiresAt: 0 }));
  }

  /**
   * Entries from flat `[id, stored, id, stored...]` pairs; a pair without a stored entry is left out
   */
  static #entries<T extends object>(flat: (string | null)[]): LeaseEntry<T>[] {
    return flat
      .flatMap((value, index) => (index % 2 === 0 ? [[value, flat[index + 1]] as const] : []))
      .filter((pair): pair is readonly [string, string] => typeof pair[1] === 'string')
      .map(([id, stored]) => RedisLeaseHash.#entry<T>(id, stored));
  }

  static #entry<T extends object>(id: string, stored: string): LeaseEntry<T> {
    const { expiresAt, ...record } = JSON.parse(stored) as T & { expiresAt: number };

    return { id, record: record as unknown as T, expiresAt };
  }
}
