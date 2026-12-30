import { useConstant } from '@telperion/react-utils/hooks/constant.hook';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import type { RenewalAnswer } from './demo-server';
import { RequestList } from './RequestList';
import { ServerLog } from './ServerLog';
import { SessionCard } from './SessionCard';
import { SessionLab } from './session-lab';
import './renewal.css';

const ANSWERS: readonly { answer: RenewalAnswer; label: string }[] = [
	{ answer: 'renews', label: 'renews (200)' },
	{ answer: 'refuses', label: 'refuses (401)' },
	{ answer: 'is down', label: 'is down (503)' },
];

/** Four requests that are refused together share one renewal; its answer decides what becomes of the session */
export function RenewalDemo() {
	const lab = useConstant(() => new SessionLab());
	const { state, results, log, renewal } = useObservable(lab.view$, SessionLab.initial);
	const signedIn = state.status === 'active';
	const sending = results.some(({ kind }) => kind === 'sending');

	return (
		<>
			<div className="lab-row">
				{signedIn ? (
					<button type="button" className="lab-button lab-button-quiet" onClick={() => lab.signOuts.next()}>Sign out</button>
				) : (
					<button type="button" className="lab-button" onClick={() => lab.signIns.next()}>Sign in</button>
				)}
				<button type="button" className="lab-button lab-button-quiet" disabled={!signedIn} onClick={() => lab.server.expireTokens()}>
					Expire the token
				</button>
				<button type="button" className="lab-button" disabled={sending} onClick={() => lab.rounds.next()}>
					Send {SessionLab.paths.length} requests
				</button>
			</div>
			<fieldset className="lab-row lab-choices">
				<legend>On a renewal, the server</legend>
				{ANSWERS.map(({ answer, label }) => (
					<label key={answer}>
						<input type="radio" name="renewal" checked={renewal === answer} onChange={() => lab.server.renewal$.next(answer)} /> {label}
					</label>
				))}
			</fieldset>
			<div className="lab-grid">
				<div className="lab-stack">
					<SessionCard state={state} />
					<RequestList results={results} />
				</div>
				<ServerLog log={log} />
			</div>
		</>
	);
}
