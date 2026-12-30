import type { SessionState } from '@telperion/app-kit/session';
import type { Grant } from './demo-server';

/** What `state$` says now, field by field */
export function SessionCard({ state }: { state: SessionState<Grant> }) {
	const facts = {
		status: state.status,
		...(state.status === 'active' && { identity: state.identity, accessToken: `…${state.data.accessToken.slice(-6)}` }),
		...(state.status === 'none' && { ended: String(state.ended) }),
		error: state.error === null ? 'null' : (state.error as Error).message,
	};

	return (
		<section className="lab-card" aria-label="Session">
			<h3>session.state$</h3>
			<dl className="lab-facts">
				{Object.entries(facts).map(([name, value]) => (
					<div key={name}>
						<dt>{name}</dt>
						<dd>{value}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}
