import { ApiRecords, type ApiRecord } from '@osw/lab';
import { BehaviorSubject, firstValueFrom, Subject, timer, type Observable } from 'rxjs';

/** What the demo server gives after a sign-in and a renewal */
export interface Grant {
	readonly user: string;
	readonly accessToken: string;
	readonly refreshToken: string;
}

/** How the server answers a renewal */
export type RenewalAnswer = 'renews' | 'refuses' | 'is down';

type Reply = { readonly status: number; readonly body: unknown; readonly note?: string };

/**
 * The demo's server: a class in the lab frame that answers `Request`s, so the demo works on a static
 * site and sends nothing out. An access token is `access-<when it was given>`; nothing here is a secret.
 */
export class DemoServer {
	/** The address the lab's requests are made for; the server answers them before they go out */
	static readonly origin = 'https://api.example.com';

	/** Milliseconds every answer takes */
	static readonly #latency = 400;

	/** How the next renewals are answered */
	readonly renewal$ = new BehaviorSubject<RenewalAnswer>('renews');

	/** Access tokens given up to this moment are refused */
	readonly #expired$ = new BehaviorSubject(0);
	readonly #records$ = new Subject<ApiRecord>();

	/** The requests it answered, as it answers them */
	readonly log$: Observable<ApiRecord> = this.#records$.asObservable();

	readonly #renewals: Record<RenewalAnswer, (user: string) => Reply> = {
		renews: (user) => ({ status: 200, body: DemoServer.grant(user), note: 'a new token' }),
		refuses: () => ({ status: 401, body: { code: 'session_ended' }, note: 'the session is over' }),
		'is down': () => ({ status: 503, body: null, note: 'try later' }),
	};

	static grant(user: string): Grant {
		return { user, accessToken: `access-${Date.now()}`, refreshToken: `refresh-${user}` };
	}

	/** Refuses every access token given so far */
	expireTokens(): void {
		this.#expired$.next(Date.now());
	}

	async handle(request: Request): Promise<Response> {
		const path = new URL(request.url).pathname;

		await firstValueFrom(timer(DemoServer.#latency));

		const { status, body, note } = path === '/auth/renew' ? await this.#renew(request) : this.#read(path, request);

		this.#records$.next(ApiRecords.create({ method: request.method, path, status, note }));

		return Response.json(body, { status });
	}

	async #renew(request: Request): Promise<Reply> {
		const { refreshToken } = (await request.json()) as Pick<Grant, 'refreshToken'>;

		return this.#renewals[this.renewal$.value](refreshToken.slice('refresh-'.length));
	}

	#read(path: string, request: Request): Reply {
		const given = Number(/^Bearer access-(\d+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? 0);

		return given > this.#expired$.value
			? { status: 200, body: { path } }
			: { status: 401, body: { code: 'token_expired' }, note: given ? 'expired token' : 'no token' };
	}
}
