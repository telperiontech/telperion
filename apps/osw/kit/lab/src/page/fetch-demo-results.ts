import { catchError, concat, defer, map, mergeMap, of, scan, startWith, type Observable } from 'rxjs';
import type { FetchDemoExchange } from '../fetch-demo';

/** How a request of a demo went, as its row shows it */
export interface FetchDemoResult {
	tone: 'quiet' | 'good' | 'bad';
	/** e.g. `401 · 4 ms` */
	badge: string;
	body: string;
}

/** The results of a demo's requests, by the index of their case */
export type FetchDemoResults = Readonly<Record<number, FetchDemoResult>>;

export class FetchDemoResultLog {
	static readonly #sending: FetchDemoResult = { tone: 'quiet', badge: 'sending…', body: '' };

	/** Each sent case's latest result: sending, then the answer or why there is none */
	static of(sends$: Observable<readonly number[]>, send: (index: number) => Promise<FetchDemoExchange>): Observable<FetchDemoResults> {
		return sends$.pipe(
			mergeMap((indexes) => indexes),
			mergeMap((index) =>
				concat(
					of(FetchDemoResultLog.#sending),
					defer(() => send(index)).pipe(
						map(FetchDemoResultLog.#answered),
						catchError((error: Error) => of<FetchDemoResult>({ tone: 'bad', badge: 'failed', body: error.message })),
					),
				).pipe(map((result) => [index, result] as const)),
			),
			scan((results: FetchDemoResults, [index, result]) => ({ ...results, [index]: result }), {}),
			startWith({}),
		);
	}

	static #answered({ status, body, ms }: FetchDemoExchange): FetchDemoResult {
		return { tone: status < 400 ? 'good' : 'bad', badge: `${status} · ${ms} ms`, body };
	}
}
