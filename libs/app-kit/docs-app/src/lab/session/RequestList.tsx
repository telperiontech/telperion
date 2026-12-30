import type { RequestResult } from './session-lab';

/** What each caller of `sessionFetch` got; the refusals in between are the session's business */
export function RequestList({ results }: { results: readonly RequestResult[] }) {
	return (
		<section className="lab-card" aria-label="Requests">
			<h3>What the callers got</h3>
			<ul className="lab-list">
				{results.map(({ path, kind, label }) => (
					<li key={path}>
						<code>{path}</code>
						<span className={`lab-badge lab-badge-${kind}`}>{label}</span>
					</li>
				))}
			</ul>
			{!results.length && <p className="lab-muted">No requests yet.</p>}
		</section>
	);
}
