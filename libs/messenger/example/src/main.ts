import { Request, WorkerMessageClient } from '@telperion/messenger/worker';
import { exhaustMap, fromEvent, map, Observable, startWith, switchMap, tap } from 'rxjs';

import type { Progress } from './primes';

/** The worker's methods, as the page sees them. The decorator sends the call, so the bodies stay empty. */
class Primes extends WorkerMessageClient {
	@Request('count')
	count(_limit: number): Observable<Progress> {
		return null!;
	}

	@Request('is-prime', { single: true })
	isPrime(_value: number): Promise<boolean> {
		return null!;
	}
}

const primes = new Primes(new Worker(new URL('./primes.worker.ts', import.meta.url), { type: 'module' }));

const form = document.querySelector<HTMLFormElement>('#count')!;
const progress = document.querySelector<HTMLProgressElement>('#progress')!;
const found = document.querySelector<HTMLOutputElement>('#found')!;
const candidate = document.querySelector<HTMLInputElement>('#candidate')!;
const verdict = document.querySelector<HTMLOutputElement>('#verdict')!;

// A stream of answers: the worker reports its progress while the page stays responsive.
fromEvent(form, 'submit')
	.pipe(
		tap((event) => event.preventDefault()),
		map(() => Number(new FormData(form).get('limit'))),
		exhaustMap((limit) => primes.count(limit)),
	)
	.subscribe((step) => {
		progress.value = step.percent;
		found.value = `${step.found.toLocaleString('en')} primes found (${step.percent}%)`;
	});

// One answer: a Promise.
fromEvent(candidate, 'input')
	.pipe(
		map(() => candidate.valueAsNumber || 0),
		startWith(candidate.valueAsNumber),
		switchMap(async (value) => ({ value, prime: await primes.isPrime(value) })),
	)
	.subscribe(({ value, prime }) => {
		verdict.value = `${value} is ${prime ? 'a prime' : 'not a prime'}.`;
	});
