import type { Observable, Subscription } from 'rxjs';

/**
 * The lab page's label: its origin in `#origin`, and whether its Service Worker came up in
 * `#status` and `data-server` (`ready` or `failed`) on the root, for the page's own styles
 */
export class LabStatus {
	static show(ready$: Observable<unknown>): Subscription {
		LabStatus.#text('origin', location.origin);

		return ready$.subscribe({
			next: () => LabStatus.#state('ready', 'server ready'),
			error: (error: Error) => LabStatus.#state('failed', `no server: ${error.message}`),
		});
	}

	static #state(state: 'ready' | 'failed', text: string): void {
		document.documentElement.dataset['server'] = state;
		LabStatus.#text('status', text);
	}

	static #text(id: string, text: string): void {
		(document.getElementById(id) as HTMLElement).textContent = text;
	}
}
