import { persistStorage, storagePersisted, storageUsages, type StorageUsage } from '@telperion/dom-utils/storage';
import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { BehaviorSubject, combineLatest, defaultIfEmpty, defer, exhaustMap, finalize, merge, Subject, switchMap, type Observable } from 'rxjs';

/** What the frame shows: `null` where the API is unavailable */
export interface StorageState {
	usage: StorageUsage | null;
	persisted: boolean | null;
}

/**
 * The lab origin's storage, read with the dom-utils helpers: usage every few seconds, whether it
 * is persistent, and a persist request per click. With `missing` on, the reads run while
 * `navigator.storage` is hidden, as in a browser or context without it.
 */
export class StorageLab {
	static readonly interval = 2000;

	readonly missing = new BehaviorSubject(false);
	readonly persists = new Subject<void>();

	readonly state$: Observable<StorageState> = this.missing.pipe(
		switchMap((missing) =>
			StorageLab.#withStorageApi(!missing, () =>
				combineLatest({
					// Ends without a value where the API is unavailable
					usage: fromAbortable((signal) => storageUsages({ interval: StorageLab.interval, signal })).pipe(defaultIfEmpty(null)),
					persisted: merge(defer(storagePersisted), this.persists.pipe(exhaustMap(persistStorage))),
				}),
			),
		),
	);

	/**
	 * Runs `reads` while `navigator.storage` is there or, without `available`, shadowed by an own
	 * `undefined` property, which goes again when they end. Demo only: the helpers read
	 * `globalThis.navigator` on every call, so this is all it takes to show their `null`.
	 */
	static #withStorageApi<T>(available: boolean, reads: () => Observable<T>): Observable<T> {
		const hidden = available ? [] : ['storage'];

		return defer(() => {
			hidden.forEach((name) => Object.defineProperty(navigator, name, { value: undefined, configurable: true }));

			return reads();
		}).pipe(finalize(() => hidden.forEach((name) => delete (navigator as unknown as Record<string, unknown>)[name])));
	}
}
