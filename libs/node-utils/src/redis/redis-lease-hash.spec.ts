import { randomUUID } from 'node:crypto';

import { Redis } from 'ioredis';

import { RedisLeaseHash } from './redis-lease-hash';
import { RedisScript } from './redis-script';

/**
 * Runs against a real Redis, and only when `REDIS_TEST_URL` is set, e.g. with a throwaway server:
 * `docker run --rm -d -p 127.0.0.1:16379:6379 redis:7-alpine` and `REDIS_TEST_URL=redis://127.0.0.1:16379`
 */
const url = process.env['REDIS_TEST_URL'];

interface Waiting {
  displayName: string;
  tags?: string[];
}

/** Waits real time, for leases to run out on the Redis clock */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

(url ? describe : describe.skip)('RedisLeaseHash (Redis)', () => {
  const lease = 200;
  let redis: Redis;
  let key: string;
  let hash: RedisLeaseHash<Waiting>;

  beforeAll(() => {
    redis = new Redis(url ?? '');
  });

  afterAll(() => redis.quit());

  beforeEach(() => {
    key = `test:lease-hash:${randomUUID()}`;
    hash = new RedisLeaseHash<Waiting>(redis, key, { lease });
  });

  afterEach(() => redis.del(key));

  it('puts an entry with a lease on the Redis clock, expiry first and the record as given', async () => {
    const [seconds, micros] = await redis.time();
    const now = Number(seconds) * 1000 + Math.floor(Number(micros) / 1000);
    const entry = await hash.put('ada', { displayName: 'Ada', tags: [] });

    expect(entry).toEqual({ id: 'ada', record: { displayName: 'Ada', tags: [] }, expiresAt: expect.any(Number) });
    expect(entry.expiresAt).toBeGreaterThanOrEqual(now + lease);
    expect(entry.expiresAt).toBeLessThan(now + lease + 1000);
    expect(await redis.hget(key, 'ada')).toBe(`{"expiresAt":${entry.expiresAt},"displayName":"Ada","tags":[]}`);
  });

  it('replaces an expiresAt of the record with the lease', async () => {
    const entry = await hash.put('ada', { displayName: 'Ada', expiresAt: 'never' } as Waiting);

    expect(entry.record).toEqual({ displayName: 'Ada' });
    expect(entry.expiresAt).toEqual(expect.any(Number));
  });

  it('puts entries without data', async () => {
    const leases = new RedisLeaseHash(redis, key, { lease });

    await expect(leases.put('ada')).resolves.toEqual({ id: 'ada', record: {}, expiresAt: expect.any(Number) });
    await expect(leases.has('ada')).resolves.toBe(true);
  });

  it('keeps the hash key twice the lease by default, or for the ttl given', async () => {
    await hash.put('ada', { displayName: 'Ada' });

    expect(await redis.pttl(key)).toBeGreaterThan(lease);
    expect(await redis.pttl(key)).toBeLessThanOrEqual(lease * 2);

    await new RedisLeaseHash<Waiting>(redis, key, { lease, ttl: 60_000 }).renew('ada');

    expect(await redis.pttl(key)).toBeGreaterThan(lease * 2);
  });

  it('renews an entry that is there, and does not bring back one that is gone', async () => {
    const first = await hash.put('ada', { displayName: 'Ada' });

    await sleep(20);

    const renewed = await hash.renew('ada');

    expect(renewed?.record).toEqual({ displayName: 'Ada' });
    expect(renewed?.expiresAt).toBeGreaterThan(first.expiresAt);
    await expect(hash.renew('alan')).resolves.toBeNull();
    expect(await redis.hexists(key, 'alan')).toBe(0);
  });

  it('tells whether an entry is there and its lease has not run out', async () => {
    await hash.put('ada', { displayName: 'Ada' });

    await expect(hash.has('ada')).resolves.toBe(true);
    await expect(hash.has('alan')).resolves.toBe(false);

    await sleep(lease + 50);

    await expect(hash.has('ada')).resolves.toBe(false);
  });

  it('lists the live entries only', async () => {
    await hash.put('ada', { displayName: 'Ada' });
    await sleep(lease + 50);
    await hash.put('alan', { displayName: 'Alan' });

    expect((await hash.live()).map(entry => entry.id)).toEqual(['alan']);
  });

  it('sweeps the entries whose lease ran out and keeps the others', async () => {
    await hash.put('ada', { displayName: 'Ada' });
    await hash.put('alan', { displayName: 'Alan' });
    await sleep(lease + 50);
    await hash.renew('alan');
    await hash.put('grace', { displayName: 'Grace' });

    const swept = await hash.sweep();

    expect(swept).toEqual([{ id: 'ada', record: { displayName: 'Ada' }, expiresAt: expect.any(Number) }]);
    expect((await redis.hkeys(key)).sort()).toEqual(['alan', 'grace']);
    await expect(hash.sweep()).resolves.toEqual([]);
  });

  it('returns each expired entry to exactly one of several sweeping servers', async () => {
    const servers = Array.from({ length: 4 }, () => new Redis(url ?? ''));
    const ids = Array.from({ length: 50 }, (_, index) => `user-${index}`);

    await Promise.all(ids.map(id => hash.put(id, { displayName: id })));
    await sleep(lease + 50);

    const swept = await Promise.all(servers.map(server => new RedisLeaseHash<Waiting>(server, key, { lease }).sweep()));

    await Promise.all(servers.map(server => server.quit()));

    expect(swept.flat().map(entry => entry.id).sort()).toEqual([...ids].sort());
  });

  it('removes an entry once, whether its lease ran out or not', async () => {
    await hash.put('ada', { displayName: 'Ada' });

    await expect(hash.remove('ada')).resolves.toEqual({ id: 'ada', record: { displayName: 'Ada' }, expiresAt: expect.any(Number) });
    await expect(hash.remove('ada')).resolves.toBeNull();
    expect(await redis.exists(key)).toBe(0);
  });

  it('loads its scripts again after the server forgot them', async () => {
    await redis.script('FLUSH');

    await expect(hash.put('ada', { displayName: 'Ada' })).resolves.toMatchObject({ id: 'ada' });
  });

  it('gives scripts the Redis clock in ms', async () => {
    const now = await new RedisScript(`${RedisScript.NOW} return now`).run<number>(redis, []);

    expect(Math.abs(now - Date.now())).toBeLessThan(5_000);
  });
});
