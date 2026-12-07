import { useCallback, useState } from 'react';
import AuthFetchProvider from '@telperion/react-utils/hooks/auth-fetch/AuthFetch.context';
import { useAuthFetch } from '@telperion/react-utils/hooks/auth-fetch/auth-fetch.hook';
import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useFetch } from '@telperion/react-utils/hooks/fetch/fetch.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { catchError, from, map, of, startWith, Subject, switchMap } from 'rxjs';
import { DemoToken } from '../../demos';
import { ServerLog } from '../ServerLog';

interface Profile {
	name: string;
	role: string;
}

type LoadProfile = ReturnType<typeof useAuthFetch<Profile>>;

/** How many widgets load the profile at once */
const WIDGETS = 3;

/** Three widgets load the profile at the same time; with an expired token, they share one refresh */
function Widgets({ onExpire }: { onExpire: () => void }) {
	const loadProfile = useAuthFetch<Profile>('api/profile');
	const loads$ = useConstant(() => new Subject<LoadProfile>());
	const results = useObservable(
		useConstant(() =>
			loads$.pipe(
				switchMap((load) =>
					from(Promise.all(Array.from({ length: WIDGETS }, () => load({})))).pipe(
						map((profiles) => profiles.map((profile) => `${profile.name}, ${profile.role}`)),
						catchError(() => of(Array.from({ length: WIDGETS }, () => 'failed'))),
						startWith(Array.from({ length: WIDGETS }, () => 'loading…')),
					),
				),
			),
		),
		Array.from({ length: WIDGETS }, () => '–'),
	);

	return (
		<>
			<div className="lab-row">
				<button type="button" className="lab-button" onClick={() => loads$.next(loadProfile)}>
					Load {WIDGETS} widgets at once
				</button>
				<button type="button" className="lab-button lab-button-quiet" onClick={onExpire}>
					Expire the token
				</button>
			</div>
			<ol className="lab-widgets">
				{results.map((result, index) => (
					<li key={index}>
						<span className="lab-muted">Widget {index + 1}</span> {result}
					</li>
				))}
			</ol>
		</>
	);
}

/**
 * `AuthFetchProvider` holds the token; `useAuthFetch` sends it, and on a 401 calls `refreshTokens` and
 * retries. Concurrent 401s wait for the same refresh.
 */
export function AuthDemo() {
	const [token, setToken] = useState(DemoToken.stale);
	const issueToken = useFetch<{ token: string }>('api/token', { method: 'POST' });
	const refreshTokens = useCallback(() => issueToken().then(({ token }) => (setToken(token), token)), [issueToken]);

	return (
		<div className="lab-grid">
			<section className="lab-card">
				<p className="lab-muted">
					Token <code>{token}</code>
				</p>
				<AuthFetchProvider token={token} refreshTokens={refreshTokens}>
					<Widgets onExpire={() => setToken(DemoToken.stale)} />
				</AuthFetchProvider>
			</section>
			<ServerLog />
		</div>
	);
}
