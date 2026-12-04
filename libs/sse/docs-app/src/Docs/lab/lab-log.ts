import { map, merge, scan, startWith, type Observable } from 'rxjs';
import type { LabRecord } from '../../scenarios';

type Change = (log: readonly LabRecord[]) => readonly LabRecord[];

/** The timeline of a demo: records in time order, the last {@link LabLog.limit} kept */
export class LabLog {
	static readonly limit = 200;

	/** The log, emptied on each `clears$` */
	static of(records$: Observable<LabRecord>, clears$: Observable<unknown>): Observable<readonly LabRecord[]> {
		return merge(
			records$.pipe(map((record): Change => (log) => LabLog.#insert(log, record))),
			clears$.pipe(map((): Change => () => [])),
		).pipe(
			scan((log, change) => change(log), [] as readonly LabRecord[]),
			startWith([] as readonly LabRecord[]),
		);
	}

	/** Records of the Service Worker can arrive after later ones of the page: kept sorted by time, not arrival */
	static #insert(log: readonly LabRecord[], record: LabRecord): readonly LabRecord[] {
		const index = log.findLastIndex((existing) => existing.at <= record.at) + 1;

		return [...log.slice(0, index), record, ...log.slice(index)].slice(-LabLog.limit);
	}
}
