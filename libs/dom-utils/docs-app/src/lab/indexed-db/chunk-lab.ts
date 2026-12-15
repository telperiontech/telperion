import type { IndexedDbChange } from '@telperion/dom-utils/indexed-db';
import { formatBytes } from '@telperion/js-utils/string/format-bytes';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { BehaviorSubject, catchError, combineLatest, concatMap, defer, from, map, merge, of, scan, share, shareReplay, startWith, Subject, switchMap, toArray, type Observable } from 'rxjs';
import { ChunkDb, type Chunk, type ChunkKey } from './chunk-db';

/** What the frame's buttons ask for */
export type ChunkAction =
	| { kind: 'put'; contentId: string }
	| { kind: 'putAll'; contentId: string }
	| { kind: 'deletePrefix'; contentId: string }
	| { kind: 'delete'; key: ChunkKey }
	| { kind: 'clear' }
	| { kind: 'newer' };

/** How the last action went, as the call it made */
export interface ChunkResult {
	ok: boolean;
	text: string;
}

/** The chunks, as the last `for await` listing read them */
export interface ChunkListing {
	chunks: readonly Chunk[];
	batchSize: number;
	error?: string;
}

export interface LoggedChange {
	id: number;
	change: IndexedDbChange;
}

type Handlers = { [K in ChunkAction['kind']]: (action: Extract<ChunkAction, { kind: K }>) => Promise<string> };

/**
 * One lab frame's instance of the demo database, as streams: the actions run one after another,
 * the listing is read again after each of them and after each change another instance reports,
 * and `outdated` follows the database's.
 */
export class ChunkLab {
	static readonly #logLimit = 6;
	static readonly batchSizes = [1, 2, 100] as const;

	readonly db = ChunkDb.open();
	readonly #store = this.db.store('chunks');

	readonly actions = new Subject<ChunkAction>();
	readonly batchSize = new BehaviorSubject<number>(2);

	readonly #handlers: Handlers = {
		put: async ({ contentId }) => {
			const key = await this.#store.put(ChunkDb.chunk(contentId, await this.#nextIndex(contentId)));

			return `put(chunk) → ${ChunkLab.key(key)}`;
		},
		putAll: async ({ contentId }) => {
			const next = await this.#nextIndex(contentId);
			const keys = await this.#store.putAll([0, 1, 2, 3].map((offset) => ChunkDb.chunk(contentId, next + offset)));

			return `putAll(4 chunks) → ${keys.length} keys in one transaction`;
		},
		deletePrefix: async ({ contentId }) => {
			await this.#store.delete(ChunkDb.prefix(contentId));

			return `delete(KeyRange.prefix(['${contentId}']))`;
		},
		delete: async ({ key }) => {
			await this.#store.delete(key);

			return `delete(${ChunkLab.key(key)})`;
		},
		clear: async () => {
			await this.#store.clear();

			return 'clear()';
		},
		newer: async () => `Opened version ${await ChunkDb.openNewer()}: every version ${this.db.version} instance closed`,
	};

	/** Each action's outcome, in order */
	readonly results$: Observable<ChunkResult> = this.actions.pipe(
		concatMap((action) =>
			defer(() => this.#handlers[action.kind](action as never)).pipe(
				map((text): ChunkResult => ({ ok: true, text })),
				catchError((error: Error) => of<ChunkResult>({ ok: false, text: ChunkLab.error(error) })),
			),
		),
		share(),
	);

	/** What other instances (the other frame, other tabs) committed: keys or ranges, never values */
	readonly changes$: Observable<IndexedDbChange> = fromAbortable((signal) => this.db.changes({ signal })).pipe(share());

	readonly log$: Observable<readonly LoggedChange[]> = this.changes$.pipe(
		scan((log: readonly LoggedChange[], change) => [{ id: (log[0]?.id ?? 0) + 1, change }, ...log].slice(0, ChunkLab.#logLimit), []),
		startWith([]),
		shareReplay(1),
	);

	readonly listing$: Observable<ChunkListing> = combineLatest([this.batchSize, merge(of(null), this.results$, this.changes$)]).pipe(
		switchMap(([batchSize]) =>
			fromAbortable((signal) => this.#store.values({ batchSize, signal })).pipe(
				toArray(),
				map((chunks): ChunkListing => ({ chunks, batchSize })),
				catchError((error: Error) => of<ChunkListing>({ chunks: [], batchSize, error: ChunkLab.error(error) })),
			),
		),
		shareReplay(1),
	);

	readonly outdated$: Observable<boolean> = from(this.db.outdated).pipe(
		map(() => true),
		startWith(false),
	);

	/** `['video-1', 3]` */
	static key([contentId, index]: ChunkKey): string {
		return `['${contentId}', ${index}]`;
	}

	static size(chunks: readonly Chunk[]): string {
		return formatBytes(chunks.reduce((total, chunk) => total + chunk.size, 0));
	}

	static error(error: Error): string {
		return `${error.name}: ${error.message}`;
	}

	/** The index after the content's last chunk */
	async #nextIndex(contentId: string): Promise<number> {
		const keys = await this.#store.getAllKeys(ChunkDb.prefix(contentId));

		return (keys.at(-1)?.[1] ?? -1) + 1;
	}
}
