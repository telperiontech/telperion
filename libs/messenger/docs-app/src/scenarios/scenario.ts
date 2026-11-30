import { EMPTY, interval, map, take, throwError, type Observable } from 'rxjs';

/** The requests every demo client can send; each transport's client implements them with `Wire.Request` stubs */
export interface ScenarioClient {
	/** `{ single: true }`: a Promise of the one value the host answers with */
	echo(text: string): Promise<string>;
	/** A stream: the host answers with several values, then completes */
	countdown(from: number): Observable<number>;
	/** The host answers with an error */
	fail(reason: string): Promise<never>;
	/** `{ single: true }` and the host completes without a value: the Promise rejects with `EmptyError` */
	silent(note: string): Promise<never>;
}

export type ScenarioName = keyof ScenarioClient;

/** One click of a demo button, as sent from the docs page to the lab for scenarios run there */
export interface ScenarioCall {
	name: ScenarioName;
	argument: string | number;
}

/** What the demo hosts answer; shared so every transport behaves the same */
export class Scenario {
	static readonly names: readonly ScenarioName[] = ['echo', 'countdown', 'fail', 'silent'];

	/** Delay between the values of a countdown, so they show up one by one */
	static readonly #tick = 400;

	static echo(text: string): string {
		return text;
	}

	static countdown(from: number): Observable<number> {
		return interval(Scenario.#tick).pipe(
			take(from + 1),
			map((index) => from - index),
		);
	}

	static fail(reason: string): Observable<never> {
		return throwError(() => new Error(reason));
	}

	static silent(): Observable<never> {
		return EMPTY;
	}

	/** Sends `call` through `client`; for scenarios the docs page asks the lab to run */
	static run(client: ScenarioClient, { name, argument }: ScenarioCall): Observable<unknown> | Promise<unknown> {
		return name === 'countdown' ? client.countdown(Number(argument)) : client[name](String(argument));
	}
}
