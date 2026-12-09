import { catchError, concat, defer, map, mergeMap, of, scan, startWith, type Observable } from 'rxjs';
import type { DemoExchange } from '../../demos';

/** How a request of a demo went, as its row shows it */
export interface DemoResult {
	tone: 'quiet' | 'good' | 'bad';
	/** e.g. `401 · 4 ms` */
	badge: string;
	body: string;
}

/** The results of a demo's requests, by the index of their case */
export type DemoResults = Readonly<Record<number, DemoResult>>;

export class DemoResultLog {
	static readonly #sending: DemoResult = { tone: 'quiet', badge: 'sending…', body: '' };

	/** Each sent case's latest result: sending, then the answer or why there is none */
	static of(sends$: Observable<readonly number[]>, send: (index: number) => Promise<DemoExchange>): Observable<DemoResults> {
		return sends$.pipe(
			mergeMap((indexes) => indexes),
			mergeMap((index) =>
				concat(
					of(DemoResultLog.#sending),
					defer(() => send(index)).pipe(
						map(DemoResultLog.#answered),
						catchError((error: Error) => of<DemoResult>({ tone: 'bad', badge: 'failed', body: error.message })),
					),
				).pipe(map((result) => [index, result] as const)),
			),
			scan((results: DemoResults, [index, result]) => ({ ...results, [index]: result }), {}),
			startWith({}),
		);
	}

	static #answered({ status, body, ms }: DemoExchange): DemoResult {
		return { tone: status < 400 ? 'good' : 'bad', badge: `${status} · ${ms} ms`, body };
	}
}
