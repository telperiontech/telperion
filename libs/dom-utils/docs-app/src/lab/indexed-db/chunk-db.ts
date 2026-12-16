import { IndexedDb, KeyRange, type IndexedDbMigrationStep } from '@telperion/dom-utils/indexed-db';

/** One piece of a content, as a P2P chunk cache keeps it: the bytes as a `Blob`, under `[contentId, index]` */
export interface Chunk {
	contentId: string;
	index: number;
	size: number;
	data: Blob;
}

export type ChunkKey = [contentId: string, index: number];

/** The demo database's current version */
export interface ChunkDbSchema {
	chunks: { key: ChunkKey; value: Chunk; indexes: { bySize: number } };
}

/** The demo database, on the lab's own origin: shared by every lab frame of the page */
export class ChunkDb {
	static readonly dbName = 'dom-utils-demo';

	/** The contents the demo stores chunks of */
	static readonly contents = ['video-1', 'video-2'] as const;

	/** Released steps: only ever appended to. The version is their number, 2 */
	static readonly migrations: [IndexedDbMigrationStep, ...IndexedDbMigrationStep[]] = [
		/* 1 */ (m) => m.createStore('chunks', { keyPath: ['contentId', 'index'] }),
		/* 2 */ (m) => m.store('chunks').createIndex('bySize', 'size'),
	];

	/** What a newer release would append: opening with it upgrades the database to version 3 */
	static readonly #nextStep: IndexedDbMigrationStep = (m) => m.createStore('manifests');

	static open(): IndexedDb<ChunkDbSchema> {
		// A cache: its chunks can be fetched again, so writes need not wait for the disk
		return new IndexedDb<ChunkDbSchema>(ChunkDb.dbName, { migrations: ChunkDb.migrations, durability: 'relaxed' });
	}

	/**
	 * Opens the database the way a newer release (in another tab) would: with one more step. Every
	 * open instance of version 2 closes at once, and its `outdated` resolves.
	 */
	static async openNewer(): Promise<number> {
		const newer = new IndexedDb(ChunkDb.dbName, { migrations: [...ChunkDb.migrations, ChunkDb.#nextStep] });

		await newer.store('chunks').count(); // opens on first use

		newer.close();

		return newer.version;
	}

	/** Every chunk of one content: compound keys that start with `[contentId]` */
	static prefix(contentId: string): IDBKeyRange {
		return KeyRange.prefix([contentId]);
	}

	/** A chunk of a few dozen kilobytes; its size depends on its index, so the list shows it */
	static chunk(contentId: string, index: number): Chunk {
		const size = ((index % 4) + 1) * 48_000;

		return { contentId, index, size, data: new Blob([new Uint8Array(size)]) };
	}

	/**
	 * Deletes the demo database, e.g. after the newer version, which this code cannot open, and
	 * reloads the frame. `IndexedDb` has no delete: this is the browser's own call.
	 */
	static deleteAndReload(): void {
		const request = indexedDB.deleteDatabase(ChunkDb.dbName);

		request.onsuccess = request.onerror = request.onblocked = () => location.reload();
	}
}
