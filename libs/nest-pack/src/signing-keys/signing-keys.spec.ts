import { generateKeyPairSync } from 'node:crypto';

import { days, hours } from '@telperion/js-utils/time';
import { AesGcmCipher } from '@telperion/node-utils/crypto';
import { MemoryRepository } from '@telperion/node-utils/testing/typeorm';
import { decodeProtectedHeader, jwtVerify, SignJWT } from 'jose';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SigningKeyRecord } from './signing-key.entity';
import { type SigningKeyPolicy, SigningKeySchedule } from './signing-key-schedule';
import { type PemKey, SigningKeys } from './signing-keys';
import { SigningKeysCommand } from './signing-keys.command';

const { LEAD } = SigningKeySchedule;
const { RELOAD } = SigningKeys;
const POLICY: SigningKeyPolicy = { rotationMs: days(1), retentionMs: hours(1) };
const T0 = new Date('2026-12-01T00:00:00Z');

describe('SigningKeys', () => {
  let records: MemoryRepository<SigningKeyRecord>;
  /** The Postgres channel between instances: every announcement reaches every instance. */
  let bus: Subject<void>;
  let cipher: AesGcmCipher;
  let instances: SigningKeys[];

  /** Starts an instance on the shared table, as the application bootstrap would. */
  async function start(options: { legacyKey?: PemKey | null; cipher?: AesGcmCipher } = {}): Promise<SigningKeys> {
    const keys = new SigningKeys(records.asRepository(), {
      name: 'test',
      policy: POLICY,
      cipher: options.cipher ?? cipher,
      legacyKey: options.legacyKey ?? null,
      changes: bus,
      announce: async () => bus.next(),
    });
    instances.push(keys);
    await keys.onApplicationBootstrap();

    return keys;
  }

  /** Moves the clock to `ms` after T0, lets the instances reload and waits until the table holds and `keys` publishes `count` keys. */
  async function travel(ms: number, keys: SigningKeys, count: number): Promise<void> {
    vi.setSystemTime(T0.getTime() + ms);
    await vi.advanceTimersByTimeAsync(RELOAD);
    // Generating a key takes real time (a worker thread), so the reload ends later.
    await vi.waitFor(async () => {
      expect(records.rows).toHaveLength(count);
      expect((await keys.jwks()).keys).toHaveLength(count);
    });
  }

  async function sign(keys: SigningKeys): Promise<string> {
    const { kid, privateKey } = await keys.signer();

    return new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid }).setIssuedAt().sign(privateKey);
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: T0 });
    records = new MemoryRepository<SigningKeyRecord>({ primaryKey: 'kid' });
    bus = new Subject<void>();
    cipher = new AesGcmCipher(AesGcmCipher.generateKey());
    instances = [];
  });

  afterEach(() => {
    instances.forEach((keys) => keys.onApplicationShutdown());
    vi.useRealTimers();
  });

  it('creates a first key at start, encrypted at rest and bound to its kid', async () => {
    const keys = await start();
    const [row] = records.rows;
    expect(records.rows).toHaveLength(1);
    expect(row).toMatchObject({ generation: 1, activatesAt: T0, createdAt: T0 });
    expect(row?.kid).toMatch(/^test-2026-12-01-[\w-]{8}$/);
    expect(row?.privateKey).not.toContain('PRIVATE KEY');
    expect(cipher.decrypt(row?.privateKey ?? '', `signing_key:${row?.kid}`)).toContain('BEGIN PRIVATE KEY');
    expect(await keys.jwks()).toEqual({ keys: [expect.objectContaining({ kid: row?.kid, alg: 'RS256', use: 'sig', kty: 'RSA' })] });
    expect(JSON.stringify(await keys.jwks())).not.toMatch(/"d":/);
  });

  it('imports the key from the environment as the first key, so earlier tokens stay valid', async () => {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const legacy: PemKey = { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), kid: 'idp-2026-01-01-legacy' };
    const before = await new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: legacy.kid }).setIssuedAt().sign(privateKey);
    const keys = await start({ legacyKey: legacy });
    expect(records.rows.map((row) => row.kid)).toEqual([legacy.kid]);
    await expect(jwtVerify(before, keys.verificationKeys)).resolves.toBeTruthy();
    expect(decodeProtectedHeader(await sign(keys)).kid).toBe(legacy.kid);
  });

  it('ignores the environment key once the table has keys', async () => {
    await start();

    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    await start({ legacyKey: { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), kid: 'late' } });
    expect(records.rows).toHaveLength(1);
    expect(records.rows[0]?.kid).not.toBe('late');
  });

  it('shares one key between instances', async () => {
    const a = await start();
    const b = await start();
    expect(records.rows).toHaveLength(1);
    expect((await a.signer()).kid).toBe((await b.signer()).kid);
  });

  it('does not start when the keys do not decrypt', async () => {
    await start();
    await expect(start({ cipher: new AesGcmCipher(AesGcmCipher.generateKey()) })).rejects.toBeInstanceOf(AesGcmCipher.DecryptionError);
  });

  it('publishes a successor before it signs, then retires the old key and drops it after the retention', async () => {
    const keys = await start();
    const oldToken = await sign(keys);
    const [first] = records.rows;

    await travel(days(1) - LEAD, keys, 2);

    const second = records.rows.find((row) => row.generation === 2);
    expect(second?.activatesAt.getTime()).toBe((second?.createdAt.getTime() ?? 0) + LEAD);
    expect((await keys.jwks()).keys.map((key) => key.kid)).toEqual([first?.kid, second?.kid]);
    expect((await keys.signer()).kid).toBe(first?.kid);

    vi.setSystemTime(second?.activatesAt ?? 0);
    expect((await keys.signer()).kid).toBe(second?.kid);
    expect(decodeProtectedHeader(await sign(keys)).kid).toBe(second?.kid);
    await expect(jwtVerify(oldToken, keys.verificationKeys)).resolves.toBeTruthy();
    expect(records.rows).toHaveLength(2);

    await travel((second?.activatesAt.getTime() ?? 0) - T0.getTime() + hours(1), keys, 1);
    expect(records.rows.map((row) => row.kid)).toEqual([second?.kid]);
    expect((await keys.jwks()).keys.map((key) => key.kid)).toEqual([second?.kid]);
    await expect(jwtVerify(oldToken, keys.verificationKeys)).rejects.toThrow();
  });

  it('rotates by command; other instances learn of it at once', async () => {
    const a = await start();
    const b = await start();
    const before = await sign(a);
    const added = await a.rotate(true);
    expect(added).toMatchObject({ generation: 2, state: 'current', activatesAt: T0 });
    expect((await b.signer()).kid).toBe(added.kid);
    expect((await b.jwks()).keys).toHaveLength(2);
    await expect(jwtVerify(before, b.verificationKeys)).resolves.toBeTruthy();
  });

  it('lists the keys with their states', async () => {
    const keys = await start();
    await keys.rotate(false);

    const [first, second] = records.rows;
    const output = await SigningKeysCommand.run(keys, ['list']);
    expect(output.split('\n')).toEqual([
      `${first?.kid}  #1  current  signs since ${T0.toISOString()}`,
      `${second?.kid}  #2  pending  signs from ${new Date(T0.getTime() + LEAD).toISOString()}`,
    ]);
    await expect(SigningKeysCommand.run(keys, ['drop'])).rejects.toThrow(SigningKeysCommand.USAGE);
  });
});
