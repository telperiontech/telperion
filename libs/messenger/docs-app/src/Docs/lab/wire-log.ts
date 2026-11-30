import { map, merge, scan, startWith, type Observable } from 'rxjs';
import type { RealmWireEvent } from '../../wire';

type Change = (log: readonly RealmWireEvent[]) => readonly RealmWireEvent[];

/** The wire log of a demo: events in time order, the last {@link WireLog.limit} kept */
export class WireLog {
	static readonly limit = 200;

	/** The log, emptied on each `clears$` */
	static of(wire$: Observable<RealmWireEvent>, clears$: Observable<unknown>): Observable<readonly RealmWireEvent[]> {
		return merge(
			wire$.pipe(map((event): Change => (log) => WireLog.#insert(log, event))),
			clears$.pipe(map((): Change => () => [])),
		).pipe(
			scan((log, change) => change(log), [] as readonly RealmWireEvent[]),
			startWith([] as readonly RealmWireEvent[]),
		);
	}

	/** Events of other realms can arrive after later local ones: kept sorted by time, not arrival */
	static #insert(log: readonly RealmWireEvent[], event: RealmWireEvent): readonly RealmWireEvent[] {
		const index = log.findLastIndex((existing) => existing.at <= event.at) + 1;

		return [...log.slice(0, index), event, ...log.slice(index)].slice(-WireLog.limit);
	}
}
