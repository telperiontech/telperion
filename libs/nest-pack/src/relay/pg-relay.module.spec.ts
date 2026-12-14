import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { PgOutboxWatermark, PgRelay } from '@telperion/node-utils/pg';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type PgRelayConsumer, PgRelayModule } from './pg-relay.module';
import { PgRelayRunner } from './pg-relay-runner';

type Row = Record<string, unknown>;

/** Just enough of a data source: answers by the statement's text, and records every query */
class FakeDataSource {
	readonly queries: [string, unknown[]][] = [];
	/** The consumers' cursors */
	readonly cursors = new Map<string, number>([['mailer', 0]]);
	/** The outbox' sequence values */
	rows = [1, 2, 3];
	/** Rejects every query while set */
	failure: Error | null = null;

	readonly query = async (text: string, values: unknown[]): Promise<unknown[]> => {
		this.queries.push([text, values]);

		return this.failure ? Promise.reject(this.failure) : (FakeDataSource.ANSWERS.find(([pattern]) => pattern.test(text))?.[1](this, values) ?? []);
	};

	readonly transaction = <T>(work: (manager: { query: FakeDataSource['query'] }) => Promise<T>): Promise<T> => work({ query: this.query });

	private static readonly ANSWERS: [RegExp, (db: FakeDataSource, values: unknown[]) => unknown[]][] = [
		// A look of the watermark: everything is committed and no transaction runs, so each mark settles on the next look
		[/pg_current_xact_id/, (db, [marked]) => [{ seq: String(db.rows.at(-1) ?? 0), xmin: String(db.queries.length), mark: (db.rows.at(-1) ?? 0) > Number(marked) ? String(db.queries.length) : null }]],
		[/^UPDATE/, (db, [consumer, seq]) => [db.cursors.set(String(consumer), Number(seq))].slice(1)],
		[/WHERE "consumer" = \$1/, (db, [consumer]) => [db.cursors.get(String(consumer))].flatMap(seq => (seq === undefined ? [] : [{ seq: String(seq) }]))],
		[/^SELECT \*/, (db, [after, upTo, limit]) => db.rows.filter(seq => seq > Number(after) && seq <= Number(upTo)).slice(0, Number(limit)).map(seq => ({ seq: String(seq) }))],
	];
}

@Injectable()
class Mailer implements PgRelayConsumer {
	readonly name = 'mailer';
	readonly batches: number[][] = [];

	consume(_manager: unknown, events: readonly Row[]): Promise<unknown> {
		return Promise.resolve(this.batches.push(events.map(event => Number(event['seq']))));
	}
}

@Module({ providers: [Mailer], exports: [Mailer] })
class MailModule {}

describe('PgRelayModule', () => {
	const db = new FakeDataSource();

	@Global()
	@Module({ providers: [{ provide: getDataSourceToken(), useValue: db }], exports: [getDataSourceToken()] })
	class DatabaseModule {}

	const compile = (options: Partial<Parameters<typeof PgRelayModule.forRoot<Row>>[0]> = {}) =>
		Test.createTestingModule({ imports: [DatabaseModule, PgRelayModule.forRoot({ imports: [MailModule], consumers: [Mailer], table: 'outbox', poll: 5, ...options })] }).compile();

	afterEach(() => {
		vi.restoreAllMocks();
		db.failure = null;
	});

	it('should provide the relay, its watermark and its consumers', async () => {
		const module = await compile();

		expect(module.get(PgRelay)).toBeInstanceOf(PgRelay);
		expect(module.get(PgOutboxWatermark)).toBeInstanceOf(PgOutboxWatermark);
		expect(module.get(PgRelayModule.CONSUMERS)).toEqual([module.get(Mailer)]);
		expect(module.get(PgRelayRunner)).toBeInstanceOf(PgRelayRunner);
		expect(PgRelayModule.forRoot({ consumers: [], table: 'outbox' }).exports).toEqual([PgRelay, PgOutboxWatermark]);
	});

	it('should run the relay from bootstrap to shutdown: the consumers get the rows, and nothing is asked after', async () => {
		const module = await compile();
		const mailer = module.get(Mailer);

		expect(db.queries).toEqual([]);

		await module.init();
		await vi.waitFor(() => expect(mailer.batches).toEqual([[1, 2, 3]]));
		expect(db.cursors.get('mailer')).toBe(3);
		expect(db.queries.some(([text]) => text.includes('FROM "outbox"'))).toBe(true);
		expect(db.queries.some(([text]) => text.includes('"relay_cursor"') && text.includes('FOR UPDATE SKIP LOCKED'))).toBe(true);

		await module.close();

		const asked = db.queries.length;

		await new Promise(resolve => setTimeout(resolve, 30));
		expect(db.queries).toHaveLength(asked);
	});

	it('should read with the source, the cursor table, the column and the batch it is given', async () => {
		db.cursors.set('mailer', 0);

		const read = vi.fn(async (_manager: unknown, { after }: PgRelay.Range) => [7, 8].filter(seq => seq > after));
		const module = await compile({ source: { read, seq: event => Number(event) }, cursors: 'places', column: 'position', batch: 2 } as never);

		await module.init();
		await vi.waitFor(() => expect(db.cursors.get('mailer')).toBe(8));
		await module.close();

		expect(read.mock.calls.map(([, range]) => range)).toEqual([
			{ after: 0, upTo: 3, limit: 2 },
			{ after: 8, upTo: 3, limit: 2 },
		]);
		expect(db.queries.some(([text]) => text.includes('max("position")'))).toBe(true);
		expect(db.queries.some(([text]) => text.includes('"places"'))).toBe(true);
	});

	it('should log a failure and keep running', async () => {
		const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
		const module = await compile({ restart: 5 });

		db.failure = new Error('the database is away');
		await module.init();
		await vi.waitFor(() => expect(logged).toHaveBeenCalledWith('The relay failed, starting again: the database is away'));

		const asked = db.queries.length;

		db.failure = null;
		await vi.waitFor(() => expect(db.queries.length).toBeGreaterThan(asked + 1));
		await module.close();
	});
});
