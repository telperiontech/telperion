import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { provideSseClient, SseClient } from '@telperion/ng-pack/sse-client';
import type { SseMessage } from '@telperion/sse';
import { scan } from 'rxjs';
import { ServerLog } from '../server-log';

/** What the ticker shows: the connection's state and the latest events */
interface TickerState {
	status: string;
	ticks: { id: string; time: string }[];
}

/**
 * One event stream while it is shown: the server ends each connection after a few ticks, and the
 * client reconnects with `Last-Event-ID`, so the numbers go on. Hiding it closes the stream.
 */
@Component({
	selector: 'lab-ticker',
	template: `
		<p class="lab-row">Connection <code>{{ state().status }}</code></p>
		<ol class="lab-log">
			@for (tick of state().ticks; track tick.id) {
				<li><span class="lab-method">#{{ tick.id }}</span><code>{{ tick.time }}</code></li>
			}
		</ol>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Ticker {
	private static readonly shown = 6;
	private static readonly initial: TickerState = { status: 'connecting', ticks: [] };

	/** The next state on each kind of message */
	private static readonly on: { [K in SseMessage['type']]: (state: TickerState, message: Extract<SseMessage, { type: K }>) => TickerState } = {
		open: (state) => ({ ...state, status: 'open' }),
		event: (state, { event }) => ({ ...state, ticks: [{ id: event.id, time: event.data }, ...state.ticks].slice(0, Ticker.shown) }),
		reconnecting: (state, { delay }) => ({ ...state, status: `reconnecting in ${delay} ms` }),
	};

	private static reduce(state: TickerState, message: SseMessage): TickerState {
		return (Ticker.on[message.type] as (state: TickerState, message: SseMessage) => TickerState)(state, message);
	}

	protected readonly state = toSignal(inject(SseClient).connect('api/ticks').pipe(scan(Ticker.reduce, Ticker.initial)), { initialValue: Ticker.initial });
}

@Component({
	selector: 'lab-sse-demo',
	imports: [Ticker, ServerLog],
	providers: [provideSseClient()],
	template: `
		<div class="lab-grid">
			<section class="lab-card">
				<label class="lab-choice"><input type="checkbox" [checked]="shown()" (change)="shown.set(!shown())" /> Stream open</label>
				@if (shown()) {
					<lab-ticker />
				}
			</section>
			<lab-server-log />
		</div>
	`,
	changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SseDemo {
	protected readonly shown = signal(true);
}
