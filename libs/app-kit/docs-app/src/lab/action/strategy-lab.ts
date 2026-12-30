import { action, type ActionStrategy } from '@telperion/app-kit/action';
import {
	catchError,
	combineLatest,
	concat,
	defer,
	distinctUntilChanged,
	ignoreElements,
	interval,
	map,
	merge,
	mergeMap,
	of,
	scan,
	shareReplay,
	startWith,
	Subject,
	switchMap,
	tap,
	timer,
	type Observable,
} from 'rxjs';
import { Boards, type Board, type BoardEvent } from './board';
import { Tracks } from './track';

/** The board at one moment; `now` stands still while nothing is open */
export interface BoardView {
	readonly board: Board;
	readonly now: number;
}

/** One action per strategy, all doing the same work, and what became of every call */
export class StrategyLab {
	static readonly strategies: readonly ActionStrategy[] = ['exhaust', 'switch', 'concat', 'merge', 'join', 'trailing'];

	/** Milliseconds the work of a run takes */
	static readonly duration = 1500;

	/** Presses before the board is full: `concat` runs them all, one after the other */
	static readonly limit = 6;

	/** How often the bars of open calls grow, in milliseconds */
	static readonly #tick = 50;

	readonly presses = new Subject<void>();
	readonly cancels = new Subject<void>();

	/** A run's result is its input, so an answer tells whose run it came from */
	readonly #actions = StrategyLab.strategies.map((strategy) => ({
		strategy,
		action: action((id: number) => timer(StrategyLab.duration).pipe(map(() => id)), { strategy }),
	}));

	readonly #board$: Observable<Board> = merge(
		...this.#actions.map(({ strategy, action: { started } }) => started.pipe(map((id): BoardEvent => ({ type: 'start', strategy, id, at: performance.now() })))),
		this.cancels.pipe(
			tap(() => this.#actions.forEach(({ action: { cancel } }) => cancel())),
			ignoreElements(),
		),
		this.presses.pipe(
			scan((id) => id + 1, 0),
			mergeMap((id) => concat(defer(() => of<BoardEvent>({ type: 'press', id, at: performance.now() })), this.#calls(id))),
		),
	).pipe(scan(Boards.reducer(StrategyLab.strategies), Boards.empty), startWith(Boards.empty), shareReplay({ bufferSize: 1, refCount: true }));

	readonly #now$: Observable<number> = this.#board$.pipe(
		map((board) => board.some(Tracks.isOpen)),
		distinctUntilChanged(),
		switchMap((open) => (open ? interval(StrategyLab.#tick) : of(0)).pipe(startWith(0))),
		map(() => performance.now()),
	);

	readonly view$: Observable<BoardView> = combineLatest({ board: this.#board$, now: this.#now$ });

	/** Calls every action with `id`, and tells when each call is over; a dropped one has no answer */
	#calls(id: number): Observable<BoardEvent> {
		return merge(
			...this.#actions.map(({ strategy, action: { call } }) =>
				defer(() => call(id)).pipe(
					catchError(() => of(null)),
					map((answeredBy): BoardEvent => ({ type: 'end', strategy, id, at: performance.now(), answeredBy })),
				),
			),
		);
	}
}
