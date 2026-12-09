import { type DynamicModule, type FactoryProvider, Module, type ModuleMetadata } from '@nestjs/common';
import { getDataSourceToken, getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { parseDuration } from '@telperion/js-utils/time/parse-duration';
import { seconds } from '@telperion/js-utils/time/seconds';
import { type PgConnect, PgNotifications } from '@telperion/node-utils/pg';
import { retry } from 'rxjs';
import type { DataSource, Repository } from 'typeorm';

import { SigningKeyRecord } from './signing-key.entity';
import { type PemKey, SigningKeys, type SigningKeysOptions } from './signing-keys';

/** What a service decides about its keys; the module adds the Postgres notifications between instances */
export type SigningKeysSettings = Omit<SigningKeysOptions, 'changes' | 'announce'>;

/** The settings of {@link SigningKeysModule.forRoot}: the service's decisions and the connection for `LISTEN` */
export interface SigningKeysModuleSettings extends SigningKeysSettings {
  /** Opens the dedicated connection that listens for other instances' changes, e.g. `PgNotifications.connector(databaseUrl)` */
  connect: PgConnect;
}

/** Options of {@link SigningKeysModule.forRoot} */
export interface SigningKeysModuleOptions {
  /** Modules that export what `settings.inject` needs */
  imports?: ModuleMetadata['imports'];
  /** Factory of the service's settings */
  settings: Omit<FactoryProvider<SigningKeysModuleSettings>, 'provide'>;
  /** The TypeORM data source holding `signing_key`, when it is not the default one */
  dataSource?: string;
}

/** Environment variables {@link SigningKeysModule.legacyKey} and {@link SigningKeysModule.rotationMs} read, e.g. `process.env` */
export type SigningKeysEnv = Readonly<Record<string, string | undefined>>;

/**
 * #### Signing Keys Module
 *
 * Provides {@link SigningKeys} everywhere (global). The service lists {@link SigningKeyRecord} among its TypeORM
 * entities and has a migration creating `signing_key` (see {@link SigningKeyRecord}). Instances tell each other about
 * new and deleted keys over Postgres `NOTIFY` on `signing_key_<name>` (one database may hold several services'
 * schemas, so the name keeps them apart).
 *
 * * * *
 * Example:
 * ```typescript
 * import { SigningKeysModule } from '@telperion/nest-pack/signing-keys';
 * import { AesGcmCipher } from '@telperion/node-utils/crypto';
 * import { PgNotifications } from '@telperion/node-utils/pg';
 *
 * SigningKeysModule.forRoot({
 *   settings: {
 *     inject: [ConfigService],
 *     useFactory: (config: ConfigService) => ({
 *       name: 'idp',
 *       policy: { rotationMs: SigningKeysModule.rotationMs(process.env), retentionMs: days(2) },
 *       cipher: new AesGcmCipher(config.getOrThrow('SIGNING_KEY_ENCRYPTION_KEY')),
 *       legacyKey: SigningKeysModule.legacyKey(process.env),
 *       connect: PgNotifications.connector(config.getOrThrow('DATABASE_URL')),
 *     }),
 *   },
 * });
 * ```
 */
@Module({})
export class SigningKeysModule {
  private static readonly SETTINGS = Symbol('SIGNING_KEYS_SETTINGS');

  /**
   * The key from before keys lived in the database: `JWT_PRIVATE_KEY` (PKCS#8 PEM, base64-encoded) and `JWT_KID`,
   * both or neither. Imported as the first key; afterwards both may be removed.
   *
   * @param env The environment variables
   */
  static legacyKey(env: SigningKeysEnv): PemKey | null {
    const pem = env['JWT_PRIVATE_KEY']?.trim();
    const kid = env['JWT_KID']?.trim();

    return pem && kid ? { pem: SigningKeysModule.decodePem(pem), kid } : null;
  }

  /**
   * How long a key signs before its successor takes over: `SIGNING_KEY_ROTATION` (e.g. `30d`), default 30 days
   *
   * @param env The environment variables
   */
  static rotationMs(env: SigningKeysEnv): number {
    return parseDuration(env['SIGNING_KEY_ROTATION'] || '30d');
  }

  /**
   * Decodes a base64-encoded PKCS#8 PEM, as stored in `*_PRIVATE_KEY` environment variables
   *
   * @param base64 The base64 text
   */
  static decodePem(base64: string): string {
    return Buffer.from(base64, 'base64').toString('utf8');
  }

  static forRoot(options: SigningKeysModuleOptions): DynamicModule {
    return {
      module: SigningKeysModule,
      global: true,
      imports: [TypeOrmModule.forFeature([SigningKeyRecord], options.dataSource), ...(options.imports ?? [])],
      providers: [
        { provide: SigningKeysModule.SETTINGS, ...options.settings },
        {
          provide: SigningKeys,
          inject: [getRepositoryToken(SigningKeyRecord, options.dataSource), getDataSourceToken(options.dataSource), SigningKeysModule.SETTINGS],
          useFactory: (records: Repository<SigningKeyRecord>, db: DataSource, { connect, ...settings }: SigningKeysModuleSettings) => {
            const channel = `signing_key_${settings.name}`;

            return new SigningKeys(records, {
              ...settings,
              changes: new PgNotifications(connect).listen(channel).pipe(retry({ delay: seconds(5) })),
              announce: () => db.query('SELECT pg_notify($1, $2)', [channel, '']),
            });
          },
        },
      ],
      exports: [SigningKeys],
    };
  }
}
