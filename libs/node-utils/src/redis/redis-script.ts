import { createHash } from 'node:crypto';

import type { Redis } from 'ioredis';

/**
 * What a {@link RedisScript} needs of a client: `EVALSHA` and `EVAL` (e.g. an ioredis `Redis`)
 */
export type RedisScriptClient = Pick<Redis, 'evalsha' | 'eval'>;

/**
 * A Lua script run with `EVALSHA`, and with `EVAL` when the server does not have it yet (`NOSCRIPT`, e.g. after a
 * restart or a failover), which also loads it for the next call. The SHA-1 is computed once, when the script is made.
 *
 * Keep scripts in `static` fields so each is hashed once. {@link RedisScript.NOW} is a prelude for scripts that need
 * the time: it sets `now` to the Redis clock in ms, so servers with skewed clocks agree on expiries.
 *
 * ```typescript
 * import { RedisScript } from '@telperion/node-utils/redis';
 *
 * const claim = new RedisScript(`${RedisScript.NOW}
 *   if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) then return now end
 *   return false
 * `);
 *
 * const claimedAt = await claim.run<number | null>(redis, ['job:42'], [instanceId, 30_000]);
 * ```
 *
 * Requires `ioredis` in your project.
 */
export class RedisScript {
  /**
   * Lua prelude that sets the local `now` to the Redis clock (`TIME`) in ms. Writes after `TIME` need effect
   * replication: it turns it on where Redis has `replicate_commands` (the default from Redis 7 on).
   */
  static readonly NOW = `
    if redis.replicate_commands then redis.replicate_commands() end
    local time = redis.call('TIME')
    local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
  `;

  /** The SHA-1 of the source, as `EVALSHA` takes it */
  readonly sha: string;

  /**
   * @param source The Lua source
   */
  constructor(readonly source: string) {
    this.sha = createHash('sha1').update(source).digest('hex');
  }

  /**
   * Runs the script: `EVALSHA`, then `EVAL` if the server does not know it
   *
   * @param client The connection to run it on
   * @param keys `KEYS` of the script
   * @param args `ARGV` of the script
   * @returns What the script returns, as ioredis converts it (Lua `false` and `nil` become `null`)
   */
  run<T>(client: RedisScriptClient, keys: readonly string[], args: readonly (string | number)[] = []): Promise<T> {
    return client.evalsha(this.sha, keys.length, ...keys, ...args)
      .catch((error: unknown) => RedisScript.#unlessMissing(error).then(() => client.eval(this.source, keys.length, ...keys, ...args))) as Promise<T>;
  }

  /**
   * Resolves for a `NOSCRIPT` error, and rejects with any other
   */
  static #unlessMissing(error: unknown): Promise<void> {
    return error instanceof Error && error.message.startsWith('NOSCRIPT')
      ? Promise.resolve()
      : Promise.reject(error);
  }
}
