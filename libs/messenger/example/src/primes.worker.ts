import { Listen, WorkerMessageHost } from '@telperion/messenger/worker';
import { asyncScheduler, map, Observable, observeOn, range, scan } from 'rxjs';

import { countPrimes, isPrime, type Progress } from './primes';

class PrimesHost extends WorkerMessageHost {
	/** Return an Observable to answer with a stream: every value is sent as it is emitted. */
	@Listen('count')
	count(limit: number): Observable<Progress> {
		const slice = limit / 100;

		return range(1, 100).pipe(
			observeOn(asyncScheduler),
			map((percent) => ({
				percent,
				found: countPrimes(Math.floor(slice * (percent - 1)) + 1, Math.floor(slice * percent)),
			})),
			scan((total, step) => ({ percent: step.percent, found: total.found + step.found })),
		);
	}

	/** Return a plain value or a Promise to answer once. */
	@Listen('is-prime')
	isPrime(value: number): boolean {
		return isPrime(value);
	}
}

new PrimesHost();
