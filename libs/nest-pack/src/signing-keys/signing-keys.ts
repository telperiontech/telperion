import { createPrivateKey, createPublicKey, generateKeyPair, type KeyObject } from 'node:crypto';
import { promisify } from 'node:util';

import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { tryCatch } from '@telperion/js-utils/promise/try-catch';
import { minutes } from '@telperion/js-utils/time/minutes';
import { type AesGcmCipher, randomToken } from '@telperion/node-utils/crypto';
import { createLocalJWKSet, exportJWK, type JWK, type JWTVerifyGetKey } from 'jose';
import { catchError, concat, defer, EMPTY, exhaustMap, firstValueFrom, from, interval, merge, type Observable, shareReplay, Subject, takeUntil } from 'rxjs';
import type { Repository } from 'typeorm';

import type { SigningKeyRecord } from './signing-key.entity';
import { type KeyRequest, type PlannedKey, type SigningKeyPolicy, SigningKeySchedule, type SigningKeyState } from './signing-key-schedule';

/** Public key set served at `/.well-known/jwks.json`. */
export interface JsonWebKeySet {
  keys: JWK[];
}

/** A private key in PEM form with its `kid`. */
export interface PemKey {
  /** PKCS#8 PEM of an RSA private key. */
  pem: string;
  kid: string;
}

/** What {@link SigningKeys} needs from its service. */
export interface SigningKeysOptions {
  /** The service, e.g. `idp`: prefix of new key ids and part of the notification channel. */
  name: string;
  policy: SigningKeyPolicy;
  /** Encrypts private keys at rest. */
  cipher: AesGcmCipher;
  /**
   * The key the service signed with before keys lived in the database (`JWT_PRIVATE_KEY`, `JWT_KID`). It becomes
   * the first key when there is none, so tokens it signed before the upgrade stay valid; ignored afterwards.
   */
  legacyKey: PemKey | null;
  /** Changes made by other instances (Postgres `LISTEN`): each value reloads the keys. */
  changes: Observable<unknown>;
  /** Tells the other instances that the keys changed (Postgres `NOTIFY`). */
  announce(): Promise<unknown>;
}

/** A key as an operator sees it (`signing-keys list`). */
export interface SigningKeyStatus {
  kid: string;
  generation: number;
  state: SigningKeyState;
  createdAt: Date;
  activatesAt: Date;
  /** When its successor took over; `null` while it signs or is pending. */
  retiresAt: Date | null;
  /** When it leaves the JWKS; `null` while it has not retired. */
  publishedUntil: Date | null;
}

/** A published key, ready to sign and verify. */
interface LoadedKey {
  kid: string;
  generation: number;
  activatesAt: Date;
  publicKey: JWK;
  privateKey: KeyObject;
}

/**
 * The service's RS256 signing keys, kept in its `signing_key` table and rotated on a schedule
 * ({@link SigningKeySchedule}). Every instance loads them at start, every {@link SigningKeys.RELOAD} and whenever
 * another instance announces a change, and adds or deletes keys when the schedule says so. Concurrent instances add
 * each generation once (unique `generation`); the losers just load the winner's key.
 *
 * The first load happens at application bootstrap and must succeed: without a key (or with a wrong encryption key)
 * the service does not start.
 */
export class SigningKeys implements OnApplicationBootstrap, OnApplicationShutdown {
  /** How often instances reload their keys even without an announcement. */
  static readonly RELOAD = minutes(1);

  readonly #logger: Logger;
  readonly #shutdown = new Subject<void>();
  readonly #keys: Observable<LoadedKey[]>;

  /** Resolves a token's key by its `kid` among the published keys, for verifying tokens locally. */
  readonly verificationKeys: JWTVerifyGetKey = async (header, token) => createLocalJWKSet(await this.jwks())(header, token);

  constructor(
    private readonly records: Repository<SigningKeyRecord>,
    private readonly options: SigningKeysOptions,
  ) {
    this.#logger = new Logger(`SigningKeys(${options.name})`);

    const reloads = merge(interval(SigningKeys.RELOAD), options.changes).pipe(
      exhaustMap(() =>
        from(this.#sync('schedule')).pipe(
          catchError((error: unknown) => {
            this.#logger.error(`Could not reload the signing keys; keeping the loaded ones: ${describeError(error)}`);

            return EMPTY;
          }),
        ),
      ),
    );
    this.#keys = concat(
      defer(() => this.#sync('schedule')),
      reloads,
    ).pipe(takeUntil(this.#shutdown), shareReplay(1));
  }

  /** The key that signs now. */
  async signer(): Promise<{ kid: string; privateKey: KeyObject }> {
    const current = SigningKeySchedule.current(await firstValueFrom(this.#keys), new Date());

    return current ?? Promise.reject(new Error(`No ${this.options.name} signing key`));
  }

  /** The published public keys: pending, current and retired ones. */
  async jwks(): Promise<JsonWebKeySet> {
    const keys = SigningKeySchedule.published(await firstValueFrom(this.#keys), new Date(), this.options.policy);

    return { keys: keys.map((key) => key.publicKey) };
  }

  /**
   * Adds a successor now, whether or not one is due. Normally it is published first and signs after
   * {@link SigningKeySchedule.LEAD}; with `immediate` it signs at once (after a leak, say), and verifiers that
   * fetched the JWKS less than 30 seconds earlier refuse its tokens until they fetch again.
   */
  async rotate(immediate: boolean): Promise<SigningKeyStatus> {
    const statuses = await this.#sync(immediate ? 'rotate-now' : 'rotate').then(() => this.status());

    return statuses.at(-1) ?? Promise.reject(new Error(`No ${this.options.name} signing key`));
  }

  /** Every key in the table with its state now, oldest first. */
  async status(): Promise<SigningKeyStatus[]> {
    const records = await this.records.find({ order: { generation: 'ASC' } });
    const now = new Date();
    const { policy } = this.options;

    return records.map((record) => ({
      kid: record.kid,
      generation: record.generation,
      state: SigningKeySchedule.state(records, record, now, policy),
      createdAt: record.createdAt,
      activatesAt: record.activatesAt,
      retiresAt: SigningKeySchedule.retiresAt(records, record, now),
      publishedUntil: SigningKeySchedule.publishedUntil(records, record, now, policy),
    }));
  }

  async onApplicationBootstrap(): Promise<void> {
    const { kid } = await this.signer();
    this.#logger.log(`Signing with key ${kid}`);
  }

  onApplicationShutdown(): void {
    this.#shutdown.next();
    this.#shutdown.complete();
  }

  /** Adds the key the schedule asks for and deletes expired ones, announces any change, and loads the published keys. */
  async #sync(request: KeyRequest): Promise<LoadedKey[]> {
    const now = new Date();
    const { policy } = this.options;
    const records = await this.records.find();
    const planned = [SigningKeySchedule.next(records, now, policy, request)].filter((key) => key !== null);
    const expired = SigningKeySchedule.expired(records, now, policy);
    const writes = [...planned.map((key) => this.#add(key, now)), ...expired.map((key) => this.#remove(key))];
    await Promise.all(writes);

    const changed = writes.length > 0;

    if (changed) {
      await this.options.announce();
    }

    const loaded = changed ? await this.records.find() : records;

    return SigningKeySchedule.published(loaded, now, policy).map((record) => this.#load(record));
  }

  async #add(planned: PlannedKey, now: Date): Promise<void> {
    const { pem, kid } = (planned.generation === 1 ? this.options.legacyKey : null) ?? (await SigningKeys.#generate(this.options.name, now));
    const privateKey = createPrivateKey(pem);
    const publicKey: JWK = { ...(await exportJWK(createPublicKey(privateKey))), kid, alg: 'RS256', use: 'sig' };
    const record = this.records.create({
      kid,
      generation: planned.generation,
      privateKey: this.options.cipher.encrypt(pem, SigningKeys.#associatedData(kid)),
      publicKey,
      createdAt: now,
      activatesAt: planned.activatesAt,
    });
    const [error] = await tryCatch(this.records.save(record));
    const message = error
      ? `Key generation ${planned.generation} not added (another instance may have added it): ${describeError(error)}`
      : `Key ${kid} (generation ${planned.generation}) added; it signs from ${planned.activatesAt.toISOString()}`;
    this.#logger[error ? 'warn' : 'log'](message);
  }

  async #remove(record: SigningKeyRecord): Promise<void> {
    await this.records.delete({ kid: record.kid });
    this.#logger.log(`Key ${record.kid} (generation ${record.generation}) expired and deleted`);
  }

  #load(record: SigningKeyRecord): LoadedKey {
    const pem = this.options.cipher.decrypt(record.privateKey, SigningKeys.#associatedData(record.kid));

    return { kid: record.kid, generation: record.generation, activatesAt: record.activatesAt, publicKey: record.publicKey, privateKey: createPrivateKey(pem) };
  }

  /** Binds an encrypted private key to its row: copied into another row, it does not decrypt. */
  static #associatedData(kid: string): string {
    return `signing_key:${kid}`;
  }

  /** A new RSA 2048 key with an id like `idp-2026-12-06-q3mX0v7a`. */
  static async #generate(name: string, now: Date): Promise<PemKey> {
    const { privateKey } = await promisify(generateKeyPair)('rsa', { modulusLength: 2048 });

    return {
      pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      kid: `${name}-${now.toISOString().slice(0, 10)}-${randomToken(6)}`,
    };
  }
}
