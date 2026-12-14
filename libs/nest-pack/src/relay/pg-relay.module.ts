import { type DynamicModule, type InjectionToken, Logger, Module, type ModuleMetadata } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { describeError } from '@telperion/js-utils/error/describe-error';
import { PgOutboxWatermark, PgRelay } from '@telperion/node-utils/pg';
import type { DataSource, EntityManager } from 'typeorm';

import { PgRelayRunner } from './pg-relay-runner';

/**
 * A consumer of the relay in a TypeORM service: `consume(manager, events)` gets the `EntityManager` of the
 * transaction that moves its cursor
 */
export type PgRelayConsumer<E = Record<string, unknown>> = PgRelay.Consumer<EntityManager, E>;

/** Options of {@link PgRelayModule.forRoot} */
export interface PgRelayModuleOptions<E = Record<string, unknown>> extends Omit<PgRelay.Options<EntityManager, E>, 'source' | 'watermark' | 'consumers' | 'failed'>, PgOutboxWatermark.Options {
	/** Modules that export the consumers */
	imports?: ModuleMetadata['imports'];
	/** The injection tokens of the consumers ({@link PgRelayConsumer}), e.g. their classes */
	consumers: readonly InjectionToken[];
	/**
	 * Reads the outbox, e.g. with a repository for entities
	 *
	 * @default `PgRelay.rows(table, column)`: the rows as the driver gives them
	 */
	source?: PgRelay.Source<EntityManager, E>;
	/**
	 * How often the relay looks at the outbox, in ms
	 *
	 * @default 1000
	 */
	poll?: number;
	/** The TypeORM data source holding the outbox and the cursor table, when it is not the default one */
	dataSource?: string;
}

/**
 * #### Pg Relay Module
 *
 * Runs an outbox relay (`PgRelay` of `@telperion/node-utils/pg`) in a Nest service with TypeORM: from bootstrap to
 * shutdown it polls the outbox table and hands its rows, in the order of the sequence column and never past the
 * `PgOutboxWatermark`, to the consumers, each inside the transaction that moves its cursor. Failures are logged
 * (`PgRelay` logger) and the relay starts again. Every instance of the service may run it: one at a time feeds a
 * consumer.
 *
 * The service's own migration creates the cursor table and a row per consumer (see `PgRelay`).
 *
 * * * *
 * Example:
 * ```typescript
 * import { type PgRelayConsumer, PgRelayModule } from '@telperion/nest-pack/relay';
 *
 * @Injectable()
 * class MailQueue implements PgRelayConsumer {
 *   readonly name = 'mailer';
 *
 *   consume(manager: EntityManager, events: readonly Record<string, unknown>[]) {
 *     return manager.insert(MailRecord, events.map(MailQueue.mail));
 *   }
 * }
 *
 * PgRelayModule.forRoot({ imports: [MailModule], consumers: [MailQueue], table: 'outbox' });
 * ```
 */
@Module({})
export class PgRelayModule {
	/** Injection token of the relay's consumers, as a list in the order of `consumers` */
	static readonly CONSUMERS = Symbol('PG_RELAY_CONSUMERS');

	/** How often the relay looks at the outbox, in ms, unless the options say otherwise */
	static readonly POLL = 1000;

	private static readonly LOGGER = new Logger(PgRelay.name);

	static forRoot<E = Record<string, unknown>>(options: PgRelayModuleOptions<E>): DynamicModule {
		const { imports = [], consumers, source = PgRelay.rows<EntityManager>(options.table, options.column) as PgRelay.Source<EntityManager, E>, poll = PgRelayModule.POLL, dataSource, ...relay } = options;

		return {
			module: PgRelayModule,
			imports: [...imports],
			providers: [
				{ provide: PgRelayModule.CONSUMERS, inject: [...consumers], useFactory: (...injected: PgRelayConsumer<E>[]) => injected },
				{ provide: PgOutboxWatermark, inject: [getDataSourceToken(dataSource)], useFactory: (db: DataSource) => new PgOutboxWatermark(db, options) },
				{
					provide: PgRelay,
					inject: [getDataSourceToken(dataSource), PgOutboxWatermark, PgRelayModule.CONSUMERS],
					useFactory: (db: DataSource, watermark: PgOutboxWatermark, injected: readonly PgRelayConsumer<E>[]) =>
						new PgRelay<EntityManager, E>(db, { ...relay, source, watermark, consumers: injected, failed: PgRelayModule.failed }),
				},
				{ provide: PgRelayRunner, inject: [PgRelay], useFactory: (running: PgRelay<EntityManager, E>) => new PgRelayRunner(running, poll) },
			],
			exports: [PgRelay, PgOutboxWatermark],
		};
	}

	/** Logs a failed round of the relay */
	private static failed(error: unknown): void {
		PgRelayModule.LOGGER.error(`The relay failed, starting again: ${describeError(error)}`);
	}
}
