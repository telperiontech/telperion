import type { MfeNavigation } from '@telperion/mfe';
import { BehaviorSubject, distinctUntilChanged, type Observable } from 'rxjs';

/** The address bar of the demo. A shell of your own uses its router, or `browserNavigation()`; the frame keeps its URL */
export class ShellAddress {
	static readonly start = '/calendar';

	readonly #history = new BehaviorSubject<readonly string[]>([ShellAddress.start]);
	readonly #url$ = new BehaviorSubject(ShellAddress.start);

	readonly url$: Observable<string> = this.#url$.pipe(distinctUntilChanged());

	readonly navigation: MfeNavigation = {
		url$: this.url$,
		navigate: async (url, { replace = false } = {}) => {
			this.#show([...this.#history.value.slice(0, replace ? -1 : undefined), url]);

			return true;
		},
	};

	/** Goes to the address before, as the browser's Back does */
	readonly back = (): void => this.#show(this.#history.value.slice(0, Math.max(1, this.#history.value.length - 1)));

	#show(history: readonly string[]): void {
		this.#history.next(history);
		this.#url$.next(history.at(-1) ?? ShellAddress.start);
	}
}
