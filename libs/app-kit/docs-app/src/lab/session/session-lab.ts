import type { ApiRecord } from '@osw/lab';
import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { createSession, storedSession, type SessionState } from '@telperion/app-kit/session';
import { sessionFetch } from '@telperion/app-kit/session/http';
import {
	catchError,
	combineLatest,
	defer,
	ignoreElements,
	map,
	merge,
	mergeMap,
	of,
	scan,
	startWith,
	Subject,
	switchMap,
	type Observable,
} from 'rxjs';
import { DemoAuth } from './demo-auth';
import { DemoServer, type Grant, type RenewalAnswer } from './demo-server';

/** How one request of the last round went */
export interface RequestResult {
	readonly path: string;
	readonly kind: 'sending' | 'good' | 'bad';
	readonly label: string;
}

/** Everything the demo shows at one moment */
export interface SessionView {
	readonly state: SessionState<Grant>;
	readonly results: readonly RequestResult[];
	/** What the server answered since the last round began */
	readonly log: readonly ApiRecord[];
	readonly renewal: RenewalAnswer;
}

/** A real session and `sessionFetch`, against a server inside the lab frame */
export class SessionLab {
	/** The requests of one round, sent together */
	static readonly paths = ['/profile', '/orders', '/messages', '/invoices'] as const;

	/** What the demo shows before it is known */
	static readonly initial: SessionView = { state: { status: 'unknown', error: null }, results: [], log: [], renewal: 'renews' };

	readonly server = new DemoServer();
	readonly signIns = new Subject<void>();
	readonly signOuts = new Subject<void>();
	readonly rounds = new Subject<void>();

	readonly #session = createSession({
		source: storedSession<Grant>(new ReactiveWebLocalStorage('session-lab'), 'session'),
		identity: ({ user }) => user,
		renew: (grant) => DemoAuth.renew(this.server, grant),
	});

	readonly #api = sessionFetch(this.#session, {
		token: ({ accessToken }) => accessToken,
		fetch: (request) => this.server.handle(request),
	});

	readonly #changes$ = merge(
		this.signIns.pipe(mergeMap(() => this.#session.start(DemoServer.grant('ada')))),
		this.signOuts.pipe(mergeMap(() => this.#session.end())),
	).pipe(ignoreElements());

	readonly #results$: Observable<readonly RequestResult[]> = this.rounds.pipe(
		switchMap(() => combineLatest(SessionLab.paths.map((path) => this.#send(path)))),
		startWith([]),
	);

	readonly #log$: Observable<readonly ApiRecord[]> = this.rounds.pipe(
		startWith(undefined),
		switchMap(() => this.server.log$.pipe(scan((log, record) => [...log, record], [] as readonly ApiRecord[]), startWith([]))),
	);

	// The log is followed before the results, so a round's first record finds an empty log
	readonly view$: Observable<SessionView> = merge(
		this.#changes$,
		combineLatest({ log: this.#log$, state: this.#session.state$, results: this.#results$, renewal: this.server.renewal$ }),
	);

	#send(path: string): Observable<RequestResult> {
		return defer(() => this.#api(`${DemoServer.origin}${path}`)).pipe(
			map(({ ok, status }): RequestResult => ({ path, kind: ok ? 'good' : 'bad', label: String(status) })),
			catchError((error: Error) => of<RequestResult>({ path, kind: 'bad', label: error.message })),
			startWith<RequestResult>({ path, kind: 'sending', label: 'sending…' }),
		);
	}
}
